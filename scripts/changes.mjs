#!/usr/bin/env node
// Maps the code changes since a model's pinned commit onto its boxes
// (references/update.md). With --apply, moves cited line numbers that only
// shifted and pins the model to HEAD; boxes whose cited lines changed are
// listed for review and left for the update skill.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, posix } from "node:path";
import { fileURLToPath } from "node:url";

export const OTHER_MAX = 50;

// Large commits (thousands of data files) outgrow execFileSync's 1 MB default.
const git = (cwd, ...args) =>
  execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

// Hunks of `git diff -U0` as [oldStart, oldCount, newStart, newCount].
export function parseHunks(diff) {
  const hunks = [];
  for (const m of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    hunks.push([+m[1], m[2] === undefined ? 1 : +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]);
  }
  return hunks;
}

// Where old line `line` sits after the hunks: { line, changed }.
// A line inside a changed hunk maps to the hunk's new start and is flagged.
export function mapLine(line, hunks) {
  let offset = 0;
  for (const [a, b, c, d] of hunks) {
    if (b === 0) {
      // pure insertion after old line a
      if (a < line) offset += d;
      continue;
    }
    if (a + b - 1 < line) {
      offset += d - b;
      continue;
    }
    if (a <= line) return { line: Math.max(c, 1), changed: true };
  }
  return { line: line + offset, changed: false };
}

export function changes(modelPath, doc) {
  const repo = doc.meta?.repository;
  const none = { nodes: [], citedChanged: [], other: [], otherTotal: 0, otherDirs: {} };
  if (!repo) return { status: "plan", ...none };
  const cwd = git(dirname(modelPath), "rev-parse", "--show-toplevel").trim();
  const from = repo.revision;
  const to = git(cwd, "rev-parse", "HEAD").trim();
  if (from === to) return { status: "current", from, to, ...none };
  const has = (rev) => {
    try {
      git(cwd, "cat-file", "-e", `${rev}^{commit}`);
      return true;
    } catch {
      return false;
    }
  };
  if (!has(from)) return { status: "missing", from, to, ...none };
  const ancestor = (a, b) => {
    try {
      git(cwd, "merge-base", "--is-ancestor", a, b);
      return true;
    } catch (e) {
      if (e.status === 1) return false; // 1 means "not an ancestor"; anything else is a real error
      throw e;
    }
  };
  // The model describes newer code than the checkout: leave it alone.
  if (ancestor(to, from)) return { status: "ahead", from, to, ...none };
  const status = ancestor(from, to) ? "behind" : "diverged";

  const changed = new Map(); // old path -> status letter
  const renamedTo = new Map(); // old path -> new path
  const pure = new Set(); // old paths renamed with no content change (R100)
  // -z: paths unquoted, so non-ASCII names match the model's cited paths.
  // -M: a renamed file is one R row (old, new), not a delete plus an add.
  const fields = git(cwd, "diff", "-z", "--no-ext-diff", "--name-status", "-M", from, to).split("\0");
  for (let i = 0; i + 1 < fields.length; ) {
    const st = fields[i][0];
    changed.set(fields[i + 1], st);
    if (st === "R") {
      renamedTo.set(fields[i + 1], fields[i + 2]);
      if (fields[i] === "R100") pure.add(fields[i + 1]);
      // the new name did not exist at the pin: a box citing it is a bad citation
      if (!changed.has(fields[i + 2])) changed.set(fields[i + 2], "A");
    }
    i += st === "R" || st === "C" ? 3 : 2;
  }
  const hunks = new Map();
  const hunksOf = (path) => {
    if (!hunks.has(path)) {
      const paths = renamedTo.has(path) ? [path, renamedTo.get(path)] : [path];
      hunks.set(path, parseHunks(git(cwd, "diff", "-U0", "-M", "--no-ext-diff", "--no-color", from, to, "--", ...paths)));
    }
    return hunks.get(path);
  };

  const fileAt = new Map();
  // The cited line's text at the pinned commit, so a reviewer sees what it said.
  const was = (path, line) => {
    if (line === undefined) return undefined;
    if (!fileAt.has(path)) {
      try {
        fileAt.set(path, git(cwd, "show", `${from}:${path}`).split("\n"));
      } catch {
        fileAt.set(path, []); // the path was not in the pinned commit: a bad citation
      }
    }
    return fileAt.get(path)[line - 1];
  };
  const cited = new Set();
  const nodes = [];
  for (const n of Array.isArray(doc.nodes) ? doc.nodes : []) {
    if (!n || !Array.isArray(n.sources)) continue;
    const sources = n.sources.map((s) => {
      cited.add(s.path);
      const st = changed.get(s.path);
      if (st === undefined) return { ...s, state: "same" };
      if (st === "D") return { ...s, state: "gone", was: was(s.path, s.line) };
      // added since the pin: the old citation pointed at nothing
      if (st === "A") return { ...s, state: "changed" };
      const newPath = renamedTo.get(s.path);
      const rename = newPath === undefined ? {} : { newPath };
      if (s.line === undefined) {
        // a whole-file citation follows a pure rename only; an edited file needs review
        return { ...s, ...rename, state: pure.has(s.path) ? "renamed" : "file-changed" };
      }
      const m = mapLine(s.line, hunksOf(s.path));
      const end = s.end_line === undefined ? undefined : mapLine(s.end_line, hunksOf(s.path));
      if (m.changed || end?.changed) return { ...s, ...rename, state: "changed", was: was(s.path, s.line) };
      const moved = m.line === s.line && end?.line === s.end_line ? "same" : "moved";
      const state = newPath === undefined ? moved : "renamed";
      return { ...s, ...rename, newLine: m.line, ...(end ? { newEndLine: end.line } : {}), state };
    });
    if (sources.some((s) => s.state !== "same")) nodes.push({ id: n.id, label: n.label, sources });
  }
  // A cited file's new name is not news: the box follows it.
  const followed = new Set([...cited].map((p) => renamedTo.get(p)).filter(Boolean));
  const all = [...new Set([...changed.keys()].map((p) => renamedTo.get(p) ?? p))].filter(
    (p) => !cited.has(p) && !followed.has(p),
  );
  // Large commits (data refreshes) can touch thousands of files: list the
  // first OTHER_MAX and count the rest by folder.
  const otherDirs = {};
  for (const p of all) {
    const dir = posix.dirname(p).split("/").slice(0, 2).join("/");
    otherDirs[dir] = (otherDirs[dir] ?? 0) + 1;
  }
  // Cited files that changed at all: new steps or new behaviour can land in
  // them on lines no box cites yet.
  const citedChanged = [...cited].filter((p) => changed.has(p)).sort();
  return { status, from, to, nodes, citedChanged, other: all.slice(0, OTHER_MAX), otherTotal: all.length, otherDirs };
}

// Rewrites moved lines and renamed paths and pins the model to `to`. Changed
// and gone sources keep their old citation for the reviewer. Returns the
// boxes to review.
export function apply(doc, result) {
  const byId = new Map(result.nodes.map((n) => [n.id, n]));
  for (const n of doc.nodes ?? []) {
    const r = n && byId.get(n.id);
    if (!r) continue;
    n.sources = n.sources.map((s, i) => {
      const m = r.sources[i];
      if (m.state !== "moved" && m.state !== "renamed") return s;
      return {
        ...s,
        ...(m.newPath === undefined ? {} : { path: m.newPath }),
        ...(m.newLine === undefined ? {} : { line: m.newLine }),
        ...(m.newEndLine === undefined ? {} : { end_line: m.newEndLine }),
      };
    });
  }
  doc.meta.repository.revision = result.to;
  return result.nodes.filter((n) => n.sources.some((s) => !["same", "moved", "renamed"].includes(s.state)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const write = args.includes("--apply");
  const path = args.find((a) => !a.startsWith("--"));
  if (!path) {
    console.error("usage: changes.mjs <name>.workflow.json [--apply]");
    process.exit(2);
  }
  const doc = JSON.parse(readFileSync(path, "utf8"));
  const result = changes(path, doc);
  if (write && result.status !== "behind" && result.status !== "diverged") {
    console.error(`--apply: nothing to apply, the model is ${result.status}`);
  } else if (write) {
    result.review = apply(doc, result).map((n) => n.id);
    const indent = readFileSync(path, "utf8").match(/^\{\n([ \t]+)/)?.[1] ?? 2;
    writeFileSync(path, JSON.stringify(doc, null, indent) + "\n");
  }
  console.log(JSON.stringify(result, null, 1));
}
