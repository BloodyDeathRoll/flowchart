import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { decide } from "./stop-hook.mjs";

const HOOK = fileURLToPath(new URL("./stop-hook.mjs", import.meta.url));

// A repo whose model, pinned at the first commit, cites run.sh line 2.
function repo() {
  const dir = mkdtempSync(join(tmpdir(), "hook-"));
  const g = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
  g("init", "-q");
  writeFileSync(join(dir, "run.sh"), "a\nb\nc\n");
  writeFileSync(join(dir, "other.txt"), "x\n");
  g("add", "-A");
  g("commit", "-qm", "one");
  const model = {
    meta: { output: "demo.html", repository: { url: "https://github.com/o/r", revision: g("rev-parse", "HEAD") } },
    nodes: [{ id: "a", label: "A", sources: [{ path: "run.sh", line: 2 }] }],
  };
  mkdirSync(join(dir, "flowchart"));
  writeFileSync(join(dir, "flowchart", "demo.workflow.json"), JSON.stringify(model));
  g("add", "-A");
  g("commit", "-qm", "model");
  const commit = (file, text) => {
    writeFileSync(join(dir, file), text);
    g("commit", "-qam", file);
  };
  return { dir, commit };
}

test("quiet outside git, without a flowchart folder, and when the model is current", () => {
  const plain = mkdtempSync(join(tmpdir(), "plain-"));
  assert.equal(decide({ cwd: plain }), null);
  const r = repo();
  assert.equal(decide({ cwd: r.dir }), null); // only the model commit since the pin
  rmSync(plain, { recursive: true });
  rmSync(r.dir, { recursive: true });
});

test("quiet when commits touched only files the model does not draw", () => {
  const r = repo();
  r.commit("other.txt", "y\n");
  assert.equal(decide({ cwd: r.dir }), null);
  rmSync(r.dir, { recursive: true });
});

test("asks once per HEAD when a drawn file changed", () => {
  const r = repo();
  r.commit("run.sh", "a\nb2\nc\n");
  assert.match(decide({ cwd: join(r.dir, "flowchart") }), /flowchart\/demo\.workflow\.json \(run\.sh\).*\/flowchart:update/);
  assert.equal(decide({ cwd: r.dir }), null); // already asked for this HEAD
  r.commit("run.sh", "a\nb3\nc\n");
  assert.notEqual(decide({ cwd: r.dir }), null); // a new HEAD asks again
  rmSync(r.dir, { recursive: true });
});

test("never blocks twice in a row, and can be switched off", () => {
  const r = repo();
  try {
    r.commit("run.sh", "a\nb2\nc\n");
    assert.equal(decide({ cwd: r.dir, stop_hook_active: true }), null);
    process.env.FLOWCHART_HOOK = "off";
    assert.equal(decide({ cwd: r.dir }), null);
  } finally {
    delete process.env.FLOWCHART_HOOK;
    rmSync(r.dir, { recursive: true });
  }
});

test("quiet in a repo with a flowchart folder but no commit yet", () => {
  const dir = mkdtempSync(join(tmpdir(), "empty-"));
  try {
    execFileSync("git", ["-C", dir, "init", "-q"]);
    mkdirSync(join(dir, "flowchart"));
    assert.equal(decide({ cwd: dir }), null);
    assert.equal(spawnSync("node", [HOOK], { input: JSON.stringify({ cwd: dir }), encoding: "utf8" }).stdout, "");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("a HEAD already checked is not diffed again; a drawn change on a later HEAD asks", () => {
  const r = repo();
  try {
    r.commit("other.txt", "y\n");
    assert.equal(decide({ cwd: r.dir }), null); // checked: nothing drawn changed
    r.commit("run.sh", "a\nb2\nc\n");
    assert.notEqual(decide({ cwd: r.dir }), null);
  } finally {
    rmSync(r.dir, { recursive: true });
  }
});

test("the command prints a block decision as JSON, and nothing otherwise", () => {
  const r = repo();
  const run = () => spawnSync("node", [HOOK], { input: JSON.stringify({ cwd: r.dir }), encoding: "utf8" });
  assert.equal(run().stdout, "");
  r.commit("run.sh", "a\nb2\nc\n");
  const out = JSON.parse(run().stdout);
  assert.equal(out.decision, "block");
  assert.match(out.reason, /run\.sh/);
  assert.equal(spawnSync("node", [HOOK], { input: "not json", encoding: "utf8" }).status, 0);
  rmSync(r.dir, { recursive: true });
});

test("a corrupt model does not silence a valid model that is behind", () => {
  const r = repo();
  try {
    writeFileSync(join(r.dir, "flowchart", "broken.workflow.json"), "<<<<<<< conflict");
    r.commit("run.sh", "a\nb2\nc\n");
    assert.match(decide({ cwd: r.dir }), /demo\.workflow\.json/);
  } finally {
    rmSync(r.dir, { recursive: true });
  }
});

test("a git error with nothing else to ask leaves the HEAD unrecorded, so the next turn retries", () => {
  const r = repo();
  try {
    r.commit("other.txt", "y\n");
    const failing = () => {
      throw new Error("git: transient failure");
    };
    assert.equal(decide({ cwd: r.dir }, failing), null);
    assert.equal(existsSync(join(r.dir, ".git", "flowchart-hook")), false); // retried next turn
    assert.equal(decide({ cwd: r.dir }), null); // the next turn checks, finds nothing drawn changed
    assert.equal(existsSync(join(r.dir, ".git", "flowchart-hook")), true);
  } finally {
    rmSync(r.dir, { recursive: true });
  }
});
