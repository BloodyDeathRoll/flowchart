import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inventory, inventoryOf } from "./inventory.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "inventory.mjs");

// A throwaway git repo holding `files` ({ path: text }); paths in `exec` get mode 755.
function repo(files, exec = []) {
  const dir = mkdtempSync(join(tmpdir(), "inventory-"));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
  for (const p of exec) chmodSync(join(dir, p), 0o755);
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "add", "-A"]);
  return dir;
}

const ids = (dir) => inventory(dir).entries.map((e) => `${e.id} @${e.file}:${e.line}`);

test("Next.js: routes, pages, route groups, middleware and vercel crons", () => {
  const dir = repo({
    "next.config.ts": "",
    "package.json": JSON.stringify({ scripts: { dev: "next dev", build: "next build" } }, null, 2),
    "src/app/page.tsx": "",
    "src/app/(auth)/login/page.tsx": "",
    "src/app/api/play/state/route.ts": "",
    "src/app/api/play/state/route.test.ts": "",
    "src/middleware.ts": "",
    "vercel.json": '{\n  "crons": [\n    {\n      "path": "/api/cron/decay", "schedule": "0 4 * * *"\n    }\n  ]\n}\n',
  });
  const got = ids(dir);
  for (const want of [
    "page:/ @src/app/page.tsx:1",
    "page:/login @src/app/(auth)/login/page.tsx:1",
    "route:/api/play/state @src/app/api/play/state/route.ts:1",
    "middleware:src/middleware.ts @src/middleware.ts:1",
    "cron:/api/cron/decay (0 4 * * *) @vercel.json:4",
    "npm-script:. build @package.json:4",
  ]) assert.ok(got.includes(want), `${want} missing from:\n${got.join("\n")}`);
  assert.ok(!got.some((g) => g.includes("route.test")), "test files are not parts");
  assert.ok(!got.some((g) => g.startsWith("npm-script:. dev")), "dev scripts are not parts");
});

test("Python: argparse subcommands, click commands, pyproject scripts, routes", () => {
  const dir = repo({
    "pyproject.toml": '[project]\nname = "x"\n\n[project.scripts]\nrosa-pipeline = "x.cli:main"\n\n[tool.x]\na = 1\n',
    "x/cli.py": 'import argparse\np = argparse.ArgumentParser()\nsub = p.add_subparsers()\nsub.add_parser("run")\nsub.add_parser("swan-archive")\n',
    "x/tool.py": "import click\n@click.group()\ndef cli(): pass\n\n@cli.command()\ndef seed_region(): pass\n\n@cli.command(\"emit\")\ndef emit_it(): pass\n",
    "x/web.py": '@app.get("/health")\ndef h(): pass\n',
  });
  const got = ids(dir);
  for (const want of [
    "cli:rosa-pipeline @pyproject.toml:5",
    "cli:run x/cli.py @x/cli.py:4",
    "cli:swan-archive x/cli.py @x/cli.py:5",
    "cli:seed-region x/tool.py @x/tool.py:5",
    "cli:emit x/tool.py @x/tool.py:8",
    "route:GET /health x/web.py @x/web.py:1",
  ]) assert.ok(got.includes(want), `${want} missing from:\n${got.join("\n")}`);
  assert.ok(!got.some((g) => g.startsWith("cli:a ")), "only the scripts table counts");
});

test("crons in shell, in a code comment that says cron, and in workflows", () => {
  const dir = repo({
    "deploy/setup.sh": '#!/bin/sh\n# 1 2 3 4 5 not-a-cron (comment)\necho "20 2,8,14,20 * * * $REPO/publish.sh" | crontab -\n',
    "deploy/watch.py": '"""Watchdog.\nCron: 17 * * * * ~/venv/bin/python3 watch.py\n"""\nx = "1 2 3 4 5 not mentioned"\n',
    ".github/workflows/nightly.yml": "name: Nightly\non:\n  schedule:\n    - cron: '0 3 * * *'\n",
  }, ["deploy/setup.sh"]);
  const got = ids(dir);
  for (const want of [
    "cron:20 2,8,14,20 * * * deploy/setup.sh @deploy/setup.sh:3",
    "cron:17 * * * * deploy/watch.py @deploy/watch.py:2",
    "ci:nightly.yml @.github/workflows/nightly.yml:1",
    "script:deploy/setup.sh @deploy/setup.sh:1",
  ]) assert.ok(got.includes(want), `${want} missing from:\n${got.join("\n")}`);
  assert.equal(got.filter((g) => g.startsWith("cron:")).length, 3, got.join("\n"));
  const twice = ids(repo({ "c.sh": "0 1 * * * a\n0 1 * * * b\n" }));
  assert.deepEqual(twice.filter((g) => g.startsWith("cron:")), ["cron:0 1 * * * c.sh @c.sh:1", "cron:0 1 * * * c.sh #2 @c.sh:2"]);
});

test("scripts, tools, services, hooks, apps, skills and playbooks", () => {
  const dir = repo({
    "scripts/build.mjs": "",
    "scripts/README.md": "",
    "tools/spot-seed/README.md": "",
    "tools/spot-seed/seed.py": "",
    "tools/wind-bias/run.py": "",
    "docker-compose.yml": "services:\n  api:\n    image: x\n    ports:\n      - 1\n  worker:\n    image: y\nvolumes:\n  data:\n",
    "Procfile": "web: node server.js\nclock: node clock.js\n",
    "edge/wrangler.toml": 'name = "user-api"\n',
    ".githooks/pre-push": "",
    "android/app/src/main/AndroidManifest.xml": '<manifest>\n<application>\n<activity android:name="LauncherActivity">\n</application></manifest>',
    "web/index.html": "", "web/vite.config.ts": "", "web/package.json": "{}",
    "skills/adopt/SKILL.md": "",
    "docs/spot-db-scraping-playbook.md": "",
    "android/gradlew": "",
    ".superset/run.sh": "",
  }, ["android/gradlew", ".superset/run.sh"]);
  const got = ids(dir);
  for (const want of [
    "script:scripts/build.mjs @scripts/build.mjs:1",
    "tool:spot-seed @tools/spot-seed/README.md:1",
    "tool:wind-bias @tools/wind-bias/run.py:1",
    "service:api docker-compose.yml @docker-compose.yml:2",
    "service:worker docker-compose.yml @docker-compose.yml:6",
    "service:web Procfile @Procfile:1",
    "service:clock Procfile @Procfile:2",
    "service:user-api @edge/wrangler.toml:1",
    "hook:.githooks/pre-push @.githooks/pre-push:1",
    "app:activity LauncherActivity @android/app/src/main/AndroidManifest.xml:3",
    "app:web app web @web/index.html:1",
    "skill:skills/adopt @skills/adopt/SKILL.md:1",
    "doc:docs/spot-db-scraping-playbook.md @docs/spot-db-scraping-playbook.md:1",
  ]) assert.ok(got.includes(want), `${want} missing from:\n${got.join("\n")}`);
  assert.ok(!got.some((g) => /volumes|ports|data docker/.test(g)), "only services' own keys are parts");
  assert.ok(!got.some((g) => /gradlew|\.superset|scripts\/README/.test(g)), got.join("\n"));
  assert.equal(got.filter((g) => g.startsWith("tool:spot-seed")).length, 1, "one entry per tool");
});

test("a stack with no rules fails, and so does an empty inventory", () => {
  const { unknown } = inventoryOf(["go.mod", "main.go"], () => "");
  assert.deepEqual(unknown, ["Go (go.mod)"]);

  const goRepo = repo({ "go.mod": "module x\n", "scripts/run.sh": "" });
  const r1 = spawnSync("node", [SCRIPT, goRepo], { encoding: "utf8" });
  assert.equal(r1.status, 1);
  assert.match(r1.stderr, /no rules for Go \(go\.mod\)/);

  const empty = repo({ "README.md": "hello\n" });
  const r2 = spawnSync("node", [SCRIPT, empty], { encoding: "utf8" });
  assert.equal(r2.status, 1);
  assert.match(r2.stderr, /found no parts/);

  const notGit = mkdtempSync(join(tmpdir(), "inventory-nogit-"));
  const r3 = spawnSync("node", [SCRIPT, notGit], { encoding: "utf8" });
  assert.equal(r3.status, 2);
});

test("--json lists every entry with its file and line", () => {
  const dir = repo({ "scripts/a.sh": "", "scripts/b.py": "" });
  const r = spawnSync("node", [SCRIPT, dir, "--json"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const { entries, unknown, skipped } = JSON.parse(r.stdout);
  assert.deepEqual(unknown, []);
  assert.equal(skipped, 0);
  assert.deepEqual(entries.map((e) => [e.kind, e.file, e.line]), [["script", "scripts/a.sh", 1], ["script", "scripts/b.py", 1]]);
});

test("review cases: index pages, same command in two files, client calls, key order, vendored stacks", () => {
  const dir = repo({
    "next.config.js": "",
    "pages/index.tsx": "", "pages/blog/index.tsx": "", "pages/api/users/index.ts": "",
    "a/cli.py": 'sub.add_parser("run")\n', "b/cli.py": 'sub.add_parser("run")\n',
    "web/client.ts": 'api.get("/users")\nserver.post("/x")\n',
    "web/App.tsx": 'app.get("/not-a-route")\n',
    "srv/index.js": 'app.get("/health", h)\nconst env = app.get("env")\n',
    "other/vercel.json": '{"crons": {"path": "/x"}}',
    "vercel.json": '{"crons": [{"schedule": "0 1 * * *", "path": "/api/nightly"}]}',
    "examples/go-demo/go.mod": "module x\n",
    "vendor/lib/scripts/x.sh": "",
  });
  const { entries, unknown } = inventory(dir);
  const got = entries.map((e) => `${e.id} @${e.file}:${e.line}`);
  for (const want of [
    "page:/ @pages/index.tsx:1",
    "page:/blog @pages/blog/index.tsx:1",
    "route:/api/users @pages/api/users/index.ts:1",
    "cli:run a/cli.py @a/cli.py:1",
    "cli:run b/cli.py @b/cli.py:1",
    "route:GET /health srv/index.js @srv/index.js:1",
    "cron:/api/nightly (0 1 * * *) @vercel.json:1",
  ]) assert.ok(got.includes(want), `${want} missing from:\n${got.join("\n")}`);
  assert.ok(!got.some((g) => /\/users web|\/x web|not-a-route/.test(g)), `client calls counted:\n${got.join("\n")}`);
  assert.deepEqual(unknown, [], "an example's go.mod is not the product's stack");
  assert.ok(!got.some((g) => g.includes("vendor/")), "vendored scripts are not parts");
  assert.ok(!got.some((g) => /GET env/.test(g)), "a settings read is not a route");
  assert.equal(inventory(dir).skipped, 2, "the example and vendored files are counted as skipped");
});

test("--rev reads a past commit from git objects, and each entry says what a box must cite", () => {
  const dir = repo({ "tools/seed/run.py": "", "scripts/a.sh": "", "x/cli.py": 'sub.add_parser("run")\n' });
  execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "one"]);
  const first = execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  writeFileSync(join(dir, "x/cli.py"), '\n\nsub.add_parser("run")\nsub.add_parser("new")\n');
  execFileSync("git", ["-C", dir, "add", "-A"]);
  execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "two"]);

  const old = inventory(dir, first).entries;
  assert.deepEqual(old.filter((e) => e.kind === "cli").map((e) => [e.id, e.line]), [["cli:run x/cli.py", 1]]);
  const now = inventory(dir).entries;
  assert.deepEqual(now.filter((e) => e.kind === "cli").map((e) => [e.id, e.line]), [["cli:run x/cli.py", 3], ["cli:new x/cli.py", 4]]);

  const by = Object.fromEntries(now.map((e) => [e.id, e]));
  assert.equal(by["cli:run x/cli.py"].match, "line");
  assert.equal(by["script:scripts/a.sh"].match, "file");
  assert.equal(by["tool:seed"].match, "folder");
  assert.equal(by["tool:seed"].folder, "tools/seed");
});
