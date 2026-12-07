import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseHunks, mapLine, changes, apply, OTHER_MAX } from "./changes.mjs";

test("parseHunks reads counts, with 1 as the default", () => {
  const diff = "@@ -3 +3,2 @@\n-a\n+b\n+c\n@@ -10,0 +12,4 @@\n+x\n";
  assert.deepEqual(parseHunks(diff), [[3, 1, 3, 2], [10, 0, 12, 4]]);
});

test("mapLine shifts lines after a hunk and flags lines inside one", () => {
  const hunks = [[3, 1, 3, 2], [10, 0, 12, 4]]; // line 3 became 2 lines; 4 lines inserted after 10
  assert.deepEqual(mapLine(2, hunks), { line: 2, changed: false });
  assert.deepEqual(mapLine(3, hunks), { line: 3, changed: true });
  assert.deepEqual(mapLine(5, hunks), { line: 6, changed: false });
  assert.deepEqual(mapLine(10, hunks), { line: 11, changed: false });
  assert.deepEqual(mapLine(11, hunks), { line: 16, changed: false });
});

test("mapLine handles a deletion before the line", () => {
  assert.deepEqual(mapLine(9, [[2, 3, 1, 0]]), { line: 6, changed: false });
});

// A repo with run.sh and lib.sh, a model citing both, then one commit.
function repo() {
  const dir = mkdtempSync(join(tmpdir(), "repo-"));
  const g = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" });
  g("init", "-q");
  const lines = (n, tag) => Array.from({ length: n }, (_, i) => `${tag} ${i + 1}`).join("\n") + "\n";
  writeFileSync(join(dir, "run.sh"), lines(10, "run"));
  writeFileSync(join(dir, "lib.sh"), lines(5, "lib"));
  writeFileSync(join(dir, "gone.sh"), lines(3, "gone"));
  g("add", "-A");
  g("commit", "-qm", "one");
  const from = g("rev-parse", "HEAD").trim();
  mkdirSync(join(dir, "flowchart"));
  const doc = {
    meta: { output: "demo.html", repository: { url: "https://github.com/o/r", revision: from } },
    nodes: [
      { id: "a", label: "A", sources: [{ path: "run.sh", line: 8 }] },
      { id: "b", label: "B", sources: [{ path: "run.sh", line: 2 }] },
      { id: "c", label: "C", sources: [{ path: "lib.sh", line: 4 }] },
      { id: "d", label: "D", sources: [{ path: "gone.sh", line: 1 }] },
    ],
  };
  return { dir, g, from, doc, model: join(dir, "flowchart", "demo.workflow.json") };
}

test("changes reports plan and current models", () => {
  const r = repo();
  assert.equal(changes(r.model, { meta: {} }).status, "plan");
  assert.equal(changes(r.model, r.doc).status, "current");
  rmSync(r.dir, { recursive: true });
});

test("changes maps moved, changed, gone and uncited files; apply re-pins", () => {
  const r = repo();
  // two lines inserted at the top of run.sh, line 2 of run.sh rewritten in place,
  // gone.sh deleted, a new file added
  const run = ["new 1", "new 2", "run 1", "run 2 edited", ...Array.from({ length: 8 }, (_, i) => `run ${i + 3}`)];
  writeFileSync(join(r.dir, "run.sh"), run.join("\n") + "\n");
  rmSync(join(r.dir, "gone.sh"));
  writeFileSync(join(r.dir, "extra.sh"), "x\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "two");
  const to = r.g("rev-parse", "HEAD").trim();

  const result = changes(r.model, r.doc);
  assert.equal(result.status, "behind");
  assert.equal(result.to, to);
  assert.deepEqual(result.citedChanged, ["gone.sh", "run.sh"]);
  assert.deepEqual(result.other, ["extra.sh"]);
  assert.equal(result.otherTotal, 1);
  assert.deepEqual(result.otherDirs, { ".": 1 });
  const state = Object.fromEntries(result.nodes.map((n) => [n.id, n.sources[0]]));
  assert.equal(state.a.state, "moved");
  assert.equal(state.a.newLine, 10);
  assert.equal(state.b.state, "changed");
  assert.equal(state.b.was, "run 2");
  assert.equal(state.d.state, "gone");
  assert.equal(state.d.was, "gone 1");
  assert.equal(state.c, undefined); // lib.sh did not change

  const review = apply(r.doc, result);
  assert.deepEqual(review.map((n) => n.id).sort(), ["b", "d"]);
  assert.equal(r.doc.meta.repository.revision, to);
  assert.equal(r.doc.nodes[0].sources[0].line, 10);
  assert.equal(r.doc.nodes[1].sources[0].line, 2); // changed: left for review
  assert.equal(r.doc.nodes[2].sources[0].line, 4);
  rmSync(r.dir, { recursive: true });
});

test("other is capped, with the total and per-folder counts", () => {
  const r = repo();
  mkdirSync(join(r.dir, "data", "spots"), { recursive: true });
  for (let i = 0; i < OTHER_MAX + 5; i++) writeFileSync(join(r.dir, "data", "spots", `s${i}.yaml`), "x\n");
  writeFileSync(join(r.dir, "data", "top.json"), "x\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "data");
  const result = changes(r.model, r.doc);
  assert.equal(result.other.length, OTHER_MAX);
  assert.equal(result.otherTotal, OTHER_MAX + 6);
  assert.deepEqual(result.otherDirs, { "data/spots": OTHER_MAX + 5, data: 1 });
  rmSync(r.dir, { recursive: true });
});

test("a checkout older than the pin is ahead, and is left alone", () => {
  const r = repo();
  writeFileSync(join(r.dir, "lib.sh"), "changed\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "two");
  r.doc.meta.repository.revision = r.g("rev-parse", "HEAD").trim();
  r.g("checkout", "-q", r.from);
  assert.equal(changes(r.model, r.doc).status, "ahead");
  rmSync(r.dir, { recursive: true });
});

test("a pin on another branch is diverged and still maps", () => {
  const r = repo();
  r.g("checkout", "-q", "-b", "side");
  writeFileSync(join(r.dir, "lib.sh"), "side\n");
  r.g("commit", "-qam", "side");
  r.doc.meta.repository.revision = r.g("rev-parse", "HEAD").trim();
  r.g("checkout", "-q", r.from);
  r.g("checkout", "-q", "-b", "other");
  writeFileSync(join(r.dir, "extra.sh"), "x\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "other");
  const result = changes(r.model, r.doc);
  assert.equal(result.status, "diverged");
  assert.deepEqual(result.nodes.map((n) => n.id), ["c"]);
  rmSync(r.dir, { recursive: true });
});

test("a pin that is not in the repo is missing", () => {
  const r = repo();
  r.doc.meta.repository.revision = "0".repeat(40);
  writeFileSync(join(r.dir, "extra.sh"), "x\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "two");
  assert.equal(changes(r.model, r.doc).status, "missing");
  rmSync(r.dir, { recursive: true });
});

test("end_line in a changed hunk flags the source; a whole-file source is file-changed", () => {
  const r = repo();
  r.doc.nodes[2].sources = [{ path: "lib.sh", line: 1, end_line: 3 }];
  r.doc.nodes.push({ id: "e", label: "E", sources: [{ path: "lib.sh" }] });
  writeFileSync(join(r.dir, "lib.sh"), "lib 1\nlib 2\nlib 3 edited\nlib 4\nlib 5\n");
  r.g("commit", "-qam", "two");
  const result = changes(r.model, r.doc);
  const byId = Object.fromEntries(result.nodes.map((n) => [n.id, n.sources[0]]));
  assert.equal(byId.c.state, "changed");
  assert.equal(byId.c.was, "lib 1");
  assert.equal(byId.e.state, "file-changed");
  rmSync(r.dir, { recursive: true });
});

test("a cited path with non-ASCII characters is matched", () => {
  const r = repo();
  writeFileSync(join(r.dir, "café.sh"), "a\nb\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "cafe");
  r.doc.meta.repository.revision = r.g("rev-parse", "HEAD").trim();
  r.doc.nodes.push({ id: "f", label: "F", sources: [{ path: "café.sh", line: 2 }] });
  writeFileSync(join(r.dir, "café.sh"), "new\na\nb\n");
  r.g("commit", "-qam", "shift");
  const f = changes(r.model, r.doc).nodes.find((n) => n.id === "f");
  assert.equal(f.sources[0].state, "moved");
  assert.equal(f.sources[0].newLine, 3);
  rmSync(r.dir, { recursive: true });
});

test("a citation of a file missing at the pin does not throw", () => {
  const r = repo();
  r.doc.nodes.push({ id: "g", label: "G", sources: [{ path: "later.sh", line: 1 }] });
  writeFileSync(join(r.dir, "later.sh"), "x\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "later");
  const g = changes(r.model, r.doc).nodes.find((n) => n.id === "g");
  assert.equal(g.sources[0].state, "changed");
  assert.equal(g.sources[0].was, undefined);
  rmSync(r.dir, { recursive: true });
});

test("a renamed cited file is followed; a line changed in it is flagged with the new path", () => {
  const r = repo();
  r.doc.nodes[1].sources = [{ path: "run.sh", line: 2 }];
  mkdirSync(join(r.dir, "bin"));
  r.g("mv", "run.sh", "bin/run.sh");
  // one line added on top, line 2 edited; still similar enough to be a rename
  const run = ["#!/bin/sh", "run 1", "run 2 edited", ...Array.from({ length: 8 }, (_, i) => `run ${i + 3}`)];
  writeFileSync(join(r.dir, "bin", "run.sh"), run.join("\n") + "\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "rename");
  const result = changes(r.model, r.doc);
  const byId = Object.fromEntries(result.nodes.map((n) => [n.id, n.sources[0]]));
  assert.deepEqual([byId.a.state, byId.a.newPath, byId.a.newLine], ["renamed", "bin/run.sh", 9]);
  assert.deepEqual([byId.b.state, byId.b.newPath, byId.b.was], ["changed", "bin/run.sh", "run 2"]);
  assert.deepEqual(result.other, []); // bin/run.sh is the cited file's new name, not news
  const review = apply(r.doc, result);
  assert.deepEqual(r.doc.nodes[0].sources[0], { path: "bin/run.sh", line: 9 });
  assert.deepEqual(r.doc.nodes[1].sources[0], { path: "run.sh", line: 2 }); // left for review
  assert.deepEqual(review.map((n) => n.id), ["b"]);
  rmSync(r.dir, { recursive: true });
});

test("a whole-file citation follows a pure rename, and is reviewed after an edited one", () => {
  const r = repo();
  r.doc.nodes[2].sources = [{ path: "lib.sh" }];
  r.doc.nodes.push({ id: "e", label: "E", sources: [{ path: "gone.sh" }] });
  r.g("mv", "lib.sh", "lib2.sh"); // pure rename
  r.g("mv", "gone.sh", "gone2.sh"); // rename plus an edit
  writeFileSync(join(r.dir, "gone2.sh"), "gone 1\ngone 2\ngone 3\ngone 4\n");
  r.g("add", "-A");
  r.g("commit", "-qm", "renames");
  const byId = Object.fromEntries(changes(r.model, r.doc).nodes.map((n) => [n.id, n.sources[0]]));
  assert.deepEqual([byId.c.state, byId.c.newPath], ["renamed", "lib2.sh"]);
  assert.deepEqual([byId.e.state, byId.e.newPath], ["file-changed", "gone2.sh"]);
  rmSync(r.dir, { recursive: true });
});

test("citing a rename's new name, which did not exist at the pin, is flagged", () => {
  const r = repo();
  r.doc.nodes[2].sources = [{ path: "lib2.sh", line: 1 }];
  r.g("mv", "lib.sh", "lib2.sh");
  r.g("commit", "-qm", "rename");
  const c = changes(r.model, r.doc).nodes.find((n) => n.id === "c");
  assert.equal(c.sources[0].state, "changed");
  rmSync(r.dir, { recursive: true });
});
