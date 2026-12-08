#!/usr/bin/env node
// Stop hook (references/update.md): at the end of each Claude turn, asks
// Claude to run the update skill when commits since a model's pin changed a
// file the model draws, or added a part of the product (scripts/inventory.mjs)
// that no box draws and the coverage file does not list. Checks each HEAD
// once, so it asks at most once per HEAD. FLOWCHART_HOOK=off disables it.
// It never fails the turn: any error means no ask.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { changes } from "./changes.mjs";
import { coverage, coverageFile } from "./coverage.mjs";
import { inventory } from "./inventory.mjs";

const list = (xs) => xs.slice(0, 5).join(", ") + (xs.length > 5 ? ", ..." : "");
const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

// Ids of the parts at `head` that were not in the inventory at `pin`, are not
// drawn by `models` and are not in `notDrawn`. Ids name a part, not its line,
// so a part that only moved is not new.
export function newParts(root, pin, head, models, notDrawn) {
  const before = new Set(inventory(root, pin).entries.map((e) => e.id));
  const added = inventory(root, head).entries.filter((e) => !before.has(e.id));
  return coverage(added, models, notDrawn).missing.map((e) => e.id); // its errors are the render check's job
}

// Returns the reason to keep Claude working, or null to let it stop.
// `check` is changes.mjs's changes() and `parts` is newParts(); tests pass stand-ins.
export function decide({ cwd, stop_hook_active: active }, check = changes, parts = newParts) {
  if (active || process.env.FLOWCHART_HOOK === "off" || !cwd) return null;
  let root, head, state;
  try {
    root = git(cwd, "rev-parse", "--show-toplevel");
    if (!existsSync(join(root, "flowchart"))) return null;
    head = git(root, "rev-parse", "HEAD");
    state = join(git(root, "rev-parse", "--absolute-git-dir"), "flowchart-hook");
  } catch {
    return null; // not a git repo, or no commit yet
  }
  const dir = join(root, "flowchart");
  // The HEAD last checked: nothing new to look at until it moves.
  const checked = existsSync(state) ? readFileSync(state, "utf8").trim() : "";
  if (checked === head) return null;

  const behind = [];
  const products = new Map(); // coverage file -> { pin, models } for models behind HEAD
  const unchecked = new Set(); // coverage files with a page that could not be read or checked
  let failed = false;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".workflow.json")).sort()) {
    const path = join(dir, file);
    let doc, r;
    try {
      doc = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      unchecked.add(coverageFile(path));
      continue; // an unreadable model is the render check's job; it must not silence the others
    }
    try {
      r = check(path, doc);
    } catch {
      unchecked.add(coverageFile(path));
      failed = true; // a git error, perhaps transient: this model is checked again next turn
      continue;
    }
    if (r.status !== "behind" && r.status !== "diverged") continue;
    const drawn = r.citedChanged ?? [];
    if (drawn.length > 0) behind.push(`flowchart/${file} (${list(drawn)})`);
    // A product's pages share one pin (coverage.mjs fails otherwise), so the
    // first page's pin stands for them all. `diverged` means the pin still
    // exists: changes() reports a pin git has dropped as `missing`.
    const cov = coverageFile(path);
    const p = products.get(cov) ?? products.set(cov, { pin: doc.meta.repository.revision, models: [] }).get(cov);
    p.models.push(doc);
  }
  const added = [];
  for (const [cov, { pin, models }] of products) {
    // without all of a product's pages, a part a missing page draws would look undrawn
    if (unchecked.has(cov)) continue;
    try {
      // a malformed coverage file throws here and is retried each turn; render reports it
      const notDrawn = existsSync(cov) ? JSON.parse(readFileSync(cov, "utf8")).notDrawn ?? [] : [];
      const ids = parts(root, pin, head, models, Array.isArray(notDrawn) ? notDrawn : []);
      if (ids.length > 0) added.push(`${basename(cov, ".coverage.json")} (${list(ids)})`);
    } catch {
      failed = true; // checked again next turn, like a failed model check
    }
  }
  // With nothing to ask and a failed check, leave this HEAD unrecorded so the
  // next turn retries. Otherwise record it: an ask must never repeat each turn.
  if (behind.length === 0 && added.length === 0 && failed) return null;
  try {
    writeFileSync(state, head + "\n");
  } catch {
    return null;
  }
  if (behind.length === 0 && added.length === 0) return null;
  const what = [];
  if (behind.length > 0) what.push(`commits since the pinned commit changed files these models draw: ${behind.join("; ")}`);
  if (added.length > 0) what.push(`commits added parts that no box draws yet: ${added.join("; ")}`);
  return (
    `Flowchart: ${what.join("; also, ")}. ` +
    "Run the flowchart update skill (/flowchart:update) now, then finish. " +
    "If the user does not want it now, finish without it; this reminder will not repeat for this commit."
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    process.exit(0);
  }
  try {
    const reason = decide(input);
    if (reason) process.stdout.write(JSON.stringify({ decision: "block", reason }));
  } catch {
    // never fail the user's turn over the flowchart
  }
}
