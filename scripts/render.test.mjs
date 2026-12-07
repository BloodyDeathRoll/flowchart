import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const RENDER = fileURLToPath(new URL("./render.sh", import.meta.url));
const cards = [1, 2, 3, 4].map((i) => ({ dot: "slate", title: `rule ${i}`, items: ["a", "b"] }));

// A stand-in Archify that records its arguments and writes the output file.
function fakeArchify(version, { checkFails = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "archify-"));
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ version }));
  writeFileSync(
    join(dir, "bin", "archify.mjs"),
    `import { appendFileSync, writeFileSync } from "node:fs";
const a = process.argv.slice(2);
appendFileSync(${JSON.stringify(join(dir, "calls"))}, a.join(" ") + "\\n");
if (a[0] === "render") writeFileSync(a[3], "<html></html>");
if (a[0] === "check" && ${checkFails}) process.exit(1);`,
  );
  return dir;
}

function model(dir, meta) {
  const path = join(dir, "demo.workflow.json");
  writeFileSync(path, JSON.stringify({ schema_version: 2, diagram_type: "workflow", meta, cards }));
  return path;
}

function render(args, env, cwd) {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  return spawnSync("bash", [RENDER, ...args], {
    encoding: "utf8",
    cwd: cwd ?? home,
    env: { PATH: process.env.PATH, HOME: home, ...env },
  });
}

test("fails with a clear message when Archify is not installed", () => {
  const r = render([model(mkdtempSync(join(tmpdir(), "m-")), {})], {});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Archify not found/);
});

test("fails when Archify is older than 3.3.5", () => {
  const r = render([model(mkdtempSync(join(tmpdir(), "m-")), {})], { ARCHIFY_DIR: fakeArchify("3.3.4") });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Archify 3\.3\.4 .* is older than 3\.3\.5/);
});

test("a model that breaks Flowchart's rules is not rendered", () => {
  const archify = fakeArchify("3.3.5");
  const r = render([model(mkdtempSync(join(tmpdir(), "m-")), { output: "wrong.html", subtitle: "plan" })], {
    ARCHIFY_DIR: archify,
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /meta\.output must be "demo\.html"/);
});

test("a model from a plan renders next to itself, without a repo root", () => {
  const archify = fakeArchify("3.10.0");
  const dir = mkdtempSync(join(tmpdir(), "m-"));
  const r = render([model(dir, { output: "demo.html", subtitle: "Nothing built yet; docs/PLAN.md" })], {
    ARCHIFY_DIR: archify,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), join(dir, "demo.html"));
  const calls = readFileSync(join(archify, "calls"), "utf8").trim().split("\n");
  assert.match(calls[0], /^render workflow .*demo\.workflow\.json .*demo\.html --quality standard$/);
  assert.match(calls[1], /^check .*demo\.html$/);
});

test("a model from code passes the repo root to Archify", () => {
  const archify = fakeArchify("3.3.5");
  const dir = mkdtempSync(join(tmpdir(), "m-"));
  const meta = { output: "demo.html", repository: { url: "https://github.com/o/r", revision: "a".repeat(40) } };
  const r = render([model(dir, meta), join(dir, "out.html")], { ARCHIFY_DIR: archify, FLOWCHART_REPO_ROOT: "/repo" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(join(archify, "calls"), "utf8"), /out\.html --quality standard --repo-root \/repo\n/);
});

const planMeta = { output: "demo.html", subtitle: "Nothing built yet; docs/PLAN.md" };

test("ARCHIFY_DIR can be a relative path", () => {
  const archify = fakeArchify("3.3.5");
  const r = render([model(mkdtempSync(join(tmpdir(), "m-")), planMeta)], { ARCHIFY_DIR: basename(archify) }, dirname(archify));
  assert.equal(r.status, 0, r.stderr);
});

test("a failing artifact check fails the render", () => {
  const r = render([model(mkdtempSync(join(tmpdir(), "m-")), planMeta)], {
    ARCHIFY_DIR: fakeArchify("3.3.5", { checkFails: true }),
  });
  assert.equal(r.status, 1);
});

test("a model from code outside a git repo gets a clear message", () => {
  const meta = { output: "demo.html", repository: { url: "https://github.com/o/r", revision: "a".repeat(40) } };
  const r = render([model(mkdtempSync(join(tmpdir(), "m-")), meta)], { ARCHIFY_DIR: fakeArchify("3.3.5") });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /needs the git repo they are in/);
});
