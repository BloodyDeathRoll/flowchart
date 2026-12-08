import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_RANGE, coverage, coverageFile, draws, summary } from "./coverage.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "coverage.mjs");
const line = (file, l) => ({ id: `cli:x ${file}:${l}`, file, line: l, match: "line" });

test("a line-level part is drawn only by a citation of its own line or a short range around it", () => {
  const e = line("cli.py", 40);
  assert.ok(draws({ path: "cli.py", line: 40 }, e));
  assert.ok(draws({ path: "cli.py", line: 30, end_line: 45 }, e));
  assert.ok(!draws({ path: "cli.py", line: 41 }, e));
  assert.ok(!draws({ path: "cli.py" }, e), "a whole-file citation draws no single command");
  assert.ok(draws({ path: "cli.py", line: 40 - MAX_RANGE + 1, end_line: 40 }, e), "a range of exactly MAX_RANGE lines counts");
  assert.ok(!draws({ path: "cli.py", line: 40 - MAX_RANGE, end_line: 40 }, e), "a range of MAX_RANGE + 1 lines draws nothing");
  assert.ok(!draws({ path: "other.py", line: 40 }, e));
});

test("a file-level part is drawn by any line of its file; a folder-level part by any file in it", () => {
  const f = { id: "page:/play", file: "app/play/page.tsx", line: 1, match: "file" };
  assert.ok(draws({ path: "app/play/page.tsx", line: 90 }, f));
  assert.ok(!draws({ path: "app/play/lib/x.ts", line: 1 }, f));
  const d = { id: "tool:seed", file: "tools/seed/README.md", line: 1, match: "folder", folder: "tools/seed" };
  assert.ok(draws({ path: "tools/seed/seed.py", line: 3 }, d));
  assert.ok(draws({ path: "tools/seed", line: 1 }, d));
  assert.ok(!draws({ path: "tools/seed2/x.py", line: 1 }, d), "a folder is not a name prefix");
  const root = { id: "app:web app .", file: "index.html", line: 1, match: "folder", folder: "." };
  assert.ok(draws({ path: "src/main.ts", line: 1 }, root), "a web app at the repo root is drawn by any file");
});

test("coverage sorts parts into drawn, listed and missing, and rejects a bad not-drawn list", () => {
  const entries = [line("a.py", 1), line("a.py", 9), line("b.py", 1), line("c.py", 1)];
  const models = [{ nodes: [{ sources: [{ path: "a.py", line: 1 }] }] }, { nodes: [{ sources: [{ path: "a.py", line: 9 }] }] }];
  const r = coverage(entries, models, [{ id: "cli:x b.py:1", reason: "dev helper" }]);
  assert.deepEqual([r.drawn.length, r.listed.length, r.missing.map((e) => e.id)], [2, 1, ["cli:x c.py:1"]]);
  assert.deepEqual(r.errors, []);
  assert.equal(summary(r), "2 of 4 parts drawn, 1 not drawn on purpose");

  const bad = coverage(entries, models, [
    { id: "cli:x gone.py:1", reason: "old" },
    { id: "cli:x b.py:1", reason: " " },
    { id: "cli:x c.py:1", reason: "x" }, { id: "cli:x c.py:1", reason: "y" },
    { id: "cli:x a.py:1", reason: "drawn anyway" },
    { reason: "no id" },
  ]);
  assert.equal(bad.errors.length, 5, bad.errors.join("\n"));
  for (const want of [/gone\.py:1: no such part any more/, /b\.py:1: needs a "reason"/, /c\.py:1: listed twice/, /a\.py:1: drawn, so remove it/, /needs an "id"/]) {
    assert.ok(bad.errors.some((x) => want.test(x)), `${want} not in ${bad.errors.join("\n")}`);
  }
});

// A committed repo with scripts/a.sh and scripts/b.sh, and a flowchart/ folder.
function product() {
  const dir = mkdtempSync(join(tmpdir(), "coverage-"));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "flowchart"));
  writeFileSync(join(dir, "scripts", "a.sh"), "echo a\n");
  writeFileSync(join(dir, "scripts", "b.sh"), "echo b\n");
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "add", "-A"]);
  execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]);
  return [dir, execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim()];
}
const modelAt = (dir, name, rev, paths) => {
  const p = join(dir, "flowchart", `${name}.workflow.json`);
  writeFileSync(p, JSON.stringify({ meta: rev ? { repository: { url: "u", revision: rev } } : {}, nodes: paths.map((path) => ({ sources: [{ path, line: 1 }] })) }));
  return p;
};
const run = (args, env = {}) => spawnSync("node", [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, FLOWCHART_REPO_ROOT: "", ...env } });

test("the CLI reads the repo the model is in, at the model's commit", () => {
  const [dir, sha] = product();
  const m = modelAt(dir, "demo", sha, ["scripts/a.sh"]);
  // added after the pin: not a part of the commit the model draws
  writeFileSync(join(dir, "scripts", "c.sh"), "echo c\n");
  execFileSync("git", ["-C", dir, "add", "-A"]);
  execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "y"]);

  const r = run([m]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not drawn: script:scripts\/b\.sh  \(scripts\/b\.sh:1\)/);
  assert.doesNotMatch(r.stderr, /c\.sh/);
  assert.match(r.stdout, /coverage: 1 of 2 parts drawn/);

  writeFileSync(join(dir, "flowchart", "demo.coverage.json"), JSON.stringify({ notDrawn: [{ id: "script:scripts/b.sh", reason: "dev helper" }] }));
  const ok = run([m]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /1 of 2 parts drawn, 1 not drawn on purpose/);

  const json = JSON.parse(run([m, "--json"]).stdout);
  assert.deepEqual([json.drawn, json.listed, json.missing, json.errors], [1, 1, [], []]);
});

test("the CLI: plan models pass, mixed pins and a broken coverage file fail", () => {
  const [dir, sha] = product();
  const plan = modelAt(dir, "plan", undefined, []);
  assert.equal(run([plan]).status, 0);
  assert.match(run([plan]).stdout, /drawn from a plan/);

  const a = modelAt(dir, "demo", sha, ["scripts/a.sh"]);
  const b = modelAt(dir, "demo2", "b".repeat(40), ["scripts/b.sh"]);
  const mixed = run([a, b]);
  assert.equal(mixed.status, 1);
  assert.match(mixed.stderr, /pinned to different commits/);

  writeFileSync(join(dir, "flowchart", "demo.coverage.json"), "{ not json");
  assert.equal(run([a]).status, 1);
  writeFileSync(join(dir, "flowchart", "demo.coverage.json"), JSON.stringify({ notDrawn: {} }));
  assert.match(run([a]).stderr, /needs a "notDrawn" array/);
});

test("the coverage file is named after the product, whichever page is given", () => {
  assert.equal(coverageFile("f/rosa.workflow.json"), "f/rosa.coverage.json");
  assert.equal(coverageFile("f/rosa.simple.workflow.json"), "f/rosa.coverage.json");
  assert.equal(coverageFile("f/rosa.advanced.seed.workflow.json"), "f/rosa.coverage.json");
});
