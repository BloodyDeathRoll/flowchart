#!/usr/bin/env node
// Coverage check (docs/PLAN.md P5-2, references/coverage.md): every part of the
// product (scripts/inventory.mjs, read at the models' pinned commit) is cited
// by a box, or named in <dir>/<name>.coverage.json with a reason. Fails
// otherwise, and on a coverage entry for a part that no longer exists.
//
//   node scripts/coverage.mjs <dir>/<name>.workflow.json [more models of the same product] [--json]
// The repo is FLOWCHART_REPO_ROOT, else the git repo the first model is in.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inventory } from "./inventory.mjs";
import { pageOf } from "./product.mjs";

// A cited range longer than this many lines covers no line-level part: one box
// citing a whole file must not count as drawing every command in it.
export const MAX_RANGE = 50;

// Does citation `c` ({ path, line, end_line }) draw inventory entry `e`?
export function draws(c, e) {
  // a folder of "." is the repo root: any file in the repo draws it
  if (e.match === "folder") return e.folder === "." || c.path === e.folder || c.path.startsWith(e.folder + "/");
  if (c.path !== e.file) return false;
  if (e.match === "file") return true;
  if (c.line === undefined) return false;
  const end = c.end_line ?? c.line;
  return end - c.line + 1 <= MAX_RANGE && c.line <= e.line && e.line <= end;
}

// The coverage of `entries` by the boxes of `models`, given the not-drawn list.
// Returns { drawn, listed, missing, errors }.
export function coverage(entries, models, notDrawn = []) {
  const cites = models.flatMap((m) => (m.nodes || []).flatMap((n) => n.sources || []));
  const errors = [];
  const ids = new Set(entries.map((e) => e.id));
  const reasons = new Map();
  for (const [i, x] of notDrawn.entries()) {
    if (!x || typeof x.id !== "string") errors.push(`notDrawn[${i}]: needs an "id" from the inventory`);
    else if (typeof x.reason !== "string" || !x.reason.trim()) errors.push(`notDrawn[${i}] ${x.id}: needs a "reason"`);
    else if (!ids.has(x.id)) errors.push(`notDrawn[${i}] ${x.id}: no such part any more; remove it`);
    else if (reasons.has(x.id)) errors.push(`notDrawn[${i}] ${x.id}: listed twice`);
    else reasons.set(x.id, x.reason);
  }
  const drawn = [], listed = [], missing = [];
  for (const e of entries) {
    if (cites.some((c) => draws(c, e))) {
      drawn.push(e);
      if (reasons.has(e.id)) errors.push(`${e.id}: drawn, so remove it from notDrawn`);
    } else if (reasons.has(e.id)) listed.push(e);
    else missing.push(e);
  }
  return { drawn, listed, missing, errors };
}

// "62 of 80 parts drawn, 18 not drawn on purpose"
export const summary = ({ drawn, listed, missing }) => {
  const total = drawn.length + listed.length + missing.length;
  return `${drawn.length} of ${total} parts drawn` + (listed.length ? `, ${listed.length} not drawn on purpose` : "");
};

// <dir>/<name>.coverage.json, named after the product, whichever of its pages is given.
export function coverageFile(modelPath) {
  const name = pageOf(modelPath)?.name ?? basename(modelPath, ".workflow.json");
  return join(dirname(modelPath), `${name}.coverage.json`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const paths = args.filter((a) => !a.startsWith("--"));
  if (!paths.length) {
    console.error("usage: coverage.mjs <dir>/<name>.workflow.json [more models] [--json]");
    process.exit(2);
  }
  const fail = (msg) => { console.error(`coverage: ${msg}`); process.exit(1); };
  const models = paths.map((p) => {
    try { return JSON.parse(readFileSync(p, "utf8")); } catch (e) { return fail(`${p}: ${e.message}`); }
  });
  const revs = [...new Set(models.map((m) => m.meta?.repository?.revision).filter(Boolean))];
  if (!revs.length) {
    console.log("coverage: drawn from a plan, no code to cover yet");
    process.exit(0);
  }
  if (revs.length > 1) fail(`the models are pinned to different commits (${revs.join(", ")}); update them together`);

  let root = process.env.FLOWCHART_REPO_ROOT;
  if (!root) {
    try {
      root = execFileSync("git", ["-C", dirname(paths[0]), "rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
    } catch { fail(`${paths[0]} is not in a git repo; set FLOWCHART_REPO_ROOT`); }
  }
  let inv;
  try { inv = inventory(root, revs[0]); } catch (e) { fail(`cannot read commit ${revs[0]} in ${root}: ${e.message.split("\n")[0]}`); }
  if (inv.unknown.length) fail(`no inventory rules for ${inv.unknown.join(", ")}; add them to scripts/inventory.mjs`);
  if (!inv.entries.length) fail("the inventory found no parts; add rules to scripts/inventory.mjs");

  const file = coverageFile(paths[0]);
  let notDrawn = [];
  if (existsSync(file)) {
    try {
      const doc = JSON.parse(readFileSync(file, "utf8"));
      if (!Array.isArray(doc.notDrawn)) fail(`${file}: needs a "notDrawn" array`);
      notDrawn = doc.notDrawn;
    } catch (e) { fail(`${file}: ${e.message}`); }
  }
  const result = coverage(inv.entries, models, notDrawn);
  if (args.includes("--json")) {
    const brief = (e) => ({ id: e.id, file: e.file, line: e.line });
    console.log(JSON.stringify({ summary: summary(result), drawn: result.drawn.length, listed: result.listed.length,
      missing: result.missing.map(brief), errors: result.errors }, null, 2));
  } else {
    for (const e of result.missing) console.error(`not drawn: ${e.id}  (${e.file}:${e.line})`);
    for (const x of result.errors) console.error(`${file}: ${x}`);
    console.log(`coverage: ${summary(result)}`);
  }
  if (result.missing.length) console.error(`coverage: draw each part above in a box, or add it to ${file} with a reason`);
  process.exit(result.missing.length || result.errors.length ? 1 : 0);
}
