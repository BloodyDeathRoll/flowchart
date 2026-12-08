import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { advancedFlows, checkProduct, pageOf, pagesOf, tabsPage, withWidthScript } from "./product.mjs";
import { checkModel } from "./check-model.mjs";

const RENDER = fileURLToPath(new URL("./render.sh", import.meta.url));
const cards = [1, 2, 3, 4].map((i) => ({ dot: "slate", title: `rule ${i}`, items: ["a", "b"] }));

test("page names", () => {
  assert.deepEqual(pageOf("f/rosa.workflow.json"), { name: "rosa", view: undefined, flow: undefined });
  assert.deepEqual(pageOf("f/rosa.simple.workflow.json"), { name: "rosa", view: "simple", flow: undefined });
  assert.deepEqual(pageOf("f/rosa.simple.seed-spots.workflow.json"), { name: "rosa", view: "simple", flow: "seed-spots" });
  assert.deepEqual(pageOf("f/rosa.advanced.publish.workflow.json"), { name: "rosa", view: "advanced", flow: "publish" });
  assert.equal(pageOf("f/rosa.advanced.workflow.json"), null, "the Advanced overview has no model");
  assert.equal(pageOf("f/Rosa.workflow.json"), null);
  assert.equal(pageOf("f/rosa.json"), null);
});

const box = (id, flow, extra = {}) => ({ id, lane: "l", col: 0, type: "backend", label: id,
  ...(flow ? { drilldowns: [{ href: `demo.simple.${flow}.html`, label: `Inside ${id}` }] } : {}), ...extra });
const overview = (nodes) => ({ schema_version: 2, diagram_type: "workflow", meta: { output: "demo.simple.html", subtitle: "plan" }, lanes: [{ id: "l", label: "L" }], nodes, edges: [] });
const page = (view, flow) => ({ schema_version: 2, diagram_type: "workflow", lanes: [{ id: "l", label: "L" }], edges: [],
  meta: { output: `demo.${view}.${flow}.html`, subtitle: "plan", ...(view === "simple" ? { parentHref: "demo.simple.html" } : {}) },
  nodes: [box(`${flow}-step`, null, { tag: "bash" })], cards });

// A folder holding the given models; returns the overview's path.
function folder(models) {
  const dir = mkdtempSync(join(tmpdir(), "product-"));
  for (const [f, m] of Object.entries(models)) writeFileSync(join(dir, f), JSON.stringify(m));
  return join(dir, "demo.simple.workflow.json");
}

test("every overview box links to a flow that has a Simple and an Advanced page opening back to it", () => {
  const ok = folder({
    "demo.simple.workflow.json": overview([box("a", "gather"), box("b", "publish")]),
    "demo.simple.gather.workflow.json": page("simple", "gather"),
    "demo.advanced.gather.workflow.json": page("advanced", "gather"),
    "demo.simple.publish.workflow.json": page("simple", "publish"),
    "demo.advanced.publish.workflow.json": page("advanced", "publish"),
  });
  const doc = JSON.parse(readFileSync(ok, "utf8"));
  assert.deepEqual(checkProduct(ok, doc), []);
  assert.deepEqual(checkModel(ok, doc), []);
  assert.deepEqual(pagesOf(ok, doc).map((p) => p.split("/").pop()), [
    "demo.simple.workflow.json",
    "demo.simple.gather.workflow.json", "demo.advanced.gather.workflow.json",
    "demo.simple.publish.workflow.json", "demo.advanced.publish.workflow.json",
  ]);

  const wrongParent = page("advanced", "gather");
  wrongParent.meta.parentHref = "demo.simple.html";
  const bad = folder({
    "demo.simple.workflow.json": overview([box("a", "gather"), box("b", "gather"), box("c", null), box("d", "seed")]),
    "demo.simple.gather.workflow.json": page("simple", "gather"),
    "demo.advanced.gather.workflow.json": wrongParent,
    "demo.simple.seed.workflow.json": page("simple", "seed"),
    "demo.advanced.old.workflow.json": page("advanced", "old"),
  });
  const problems = checkProduct(bad, JSON.parse(readFileSync(bad, "utf8")));
  const empty = folder({ "demo.simple.workflow.json": overview([]) });
  assert.ok(checkProduct(empty, overview([])).some((p) => /needs at least one box/.test(p)));
  for (const want of [
    /box "c" is a flow, so it must link to its Simple page/,
    /two boxes link to the flow "gather"/,
    /demo\.advanced\.gather\.workflow\.json: remove meta\.parentHref/,
    /box "d" needs demo\.advanced\.seed\.workflow\.json/,
    /demo\.advanced\.old\.workflow\.json: no overview box links to the flow "old"/,
  ]) assert.ok(problems.some((p) => want.test(p)), `${want} not in:\n${problems.join("\n")}`);
});

test("all pages are drawn from code, or all from a plan", () => {
  const coded = page("advanced", "gather");
  coded.meta.repository = { url: "u", revision: "a".repeat(40) };
  const mixed = folder({
    "demo.simple.workflow.json": overview([box("a", "gather")]),
    "demo.simple.gather.workflow.json": page("simple", "gather"),
    "demo.advanced.gather.workflow.json": coded,
  });
  assert.ok(checkProduct(mixed, JSON.parse(readFileSync(mixed, "utf8"))).some((p) => /drawn from a plan, so this page cannot cite code/.test(p)));
});

test("the Advanced tab's flows follow the overview's box order", () => {
  const o = overview([box("b", "publish"), box("a", "gather")]);
  assert.deepEqual(advancedFlows(o, "demo"), [{ flow: "publish", label: "b" }, { flow: "gather", label: "a" }]);
  assert.deepEqual(advancedFlows(overview([]), "demo"), []);
});

test("check-model knows page names; Simple pages skip the detailed-view content rules", () => {
  const simple = page("simple", "gather");
  delete simple.cards;
  delete simple.nodes[0].tag;
  assert.deepEqual(checkModel("x/demo.simple.gather.workflow.json", simple), []);
  const adv = page("advanced", "gather");
  delete adv.cards;
  assert.ok(checkModel("x/demo.advanced.gather.workflow.json", adv).some((p) => /4 rules cards/.test(p)));
  assert.ok(checkModel("x/demo.advanced.workflow.json", { ...adv, meta: { output: "demo.advanced.html" } }).some((p) => /no Advanced overview/.test(p)));
});

// A stand-in Archify that writes each page and records what it rendered.
function fakeArchify() {
  const dir = mkdtempSync(join(tmpdir(), "archify-"));
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ version: "3.3.5" }));
  writeFileSync(join(dir, "bin", "archify.mjs"), `import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const a = process.argv.slice(2);
if (a[0] === "render") {
  writeFileSync(a[3], "<html></html>");
  const m = JSON.parse(readFileSync(a[2], "utf8"));
  appendFileSync(${JSON.stringify(join(dir, "rendered"))}, JSON.stringify({ out: a[3].split("/").pop(), subtitle: m.meta.subtitle, hrefs: (m.nodes || []).flatMap((n) => (n.drilldowns || []).map((d) => d.href)) }) + "\\n");
}`);
  return dir;
}

test("render.sh renders a whole product, with coverage across every page", () => {
  // a repo with two scripts: one drawn on the gather pages, one on the publish pages
  const repo = mkdtempSync(join(tmpdir(), "repo-"));
  mkdirSync(join(repo, "scripts"));
  mkdirSync(join(repo, "flowchart"));
  writeFileSync(join(repo, "scripts", "fetch.sh"), "echo\n");
  writeFileSync(join(repo, "scripts", "deploy.sh"), "echo\n");
  execFileSync("git", ["init", "-q", repo]);
  execFileSync("git", ["-C", repo, "add", "-A"]);
  execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]);
  const sha = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const meta = { repository: { url: "https://github.com/o/r", revision: sha } };
  const src = (p) => ({ sources: [{ path: p, line: 1 }] });
  const fromCode = (m, script) => ({ ...m, meta: { ...m.meta, ...meta }, nodes: m.nodes.map((n) => ({ ...n, ...src(script) })) });
  const write = (f, m) => writeFileSync(join(repo, "flowchart", f), JSON.stringify(m));
  write("demo.simple.workflow.json", fromCode(overview([box("a", "gather"), box("b", "publish")]), "scripts/fetch.sh"));
  write("demo.simple.gather.workflow.json", fromCode(page("simple", "gather"), "scripts/fetch.sh"));
  write("demo.advanced.gather.workflow.json", fromCode(page("advanced", "gather"), "scripts/fetch.sh"));
  write("demo.simple.publish.workflow.json", fromCode(page("simple", "publish"), "scripts/deploy.sh"));
  write("demo.advanced.publish.workflow.json", fromCode(page("advanced", "publish"), "scripts/deploy.sh"));

  writeFileSync(join(repo, "flowchart", "demo.advanced.html"), "an Advanced overview from an earlier version");
  const archify = fakeArchify();
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const r = spawnSync("bash", [RENDER, join(repo, "flowchart", "demo.simple.workflow.json")], {
    encoding: "utf8", cwd: home, env: { PATH: process.env.PATH, HOME: home, ARCHIFY_DIR: archify },
  });
  assert.equal(r.status, 0, r.stderr);
  const rendered = readFileSync(join(archify, "rendered"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(rendered.map((x) => x.out), [
    "demo.simple.html",
    "demo.simple.gather.html", "demo.advanced.gather.html", "demo.simple.publish.html", "demo.advanced.publish.html",
  ]);
  assert.equal(rendered[0].subtitle, "plan 2 of 2 parts drawn.", "deploy.sh is drawn only on the publish pages, and still counts");
  assert.deepEqual(rendered[0].hrefs, ["demo.simple.gather.html", "demo.simple.publish.html"]);
  assert.ok(!readdirSync(join(repo, "flowchart")).includes("demo.advanced.html"), "no Advanced overview, and a stale one is removed");

  // <name>.html shows both views as tabs; every page carries the shared-width script once
  const tabs = readFileSync(join(repo, "flowchart", "demo.html"), "utf8");
  assert.match(tabs, /src="demo\.simple\.html"/);
  assert.match(tabs, /id="advanced"[^>]*src="demo\.advanced\.gather\.html"/, "Advanced opens on the first flow");
  assert.match(tabs, /data-src="demo\.advanced\.gather\.html" aria-pressed="true">a</);
  assert.match(tabs, /data-src="demo\.advanced\.publish\.html" aria-pressed="false">b</);
  assert.match(tabs, /<title>demo<\/title>/, "no meta.title: the product name");
  for (const p of ["demo.simple", "demo.simple.gather", "demo.advanced.gather", "demo.simple.publish", "demo.advanced.publish"]) {
    const html = readFileSync(join(repo, "flowchart", `${p}.html`), "utf8");
    assert.equal(html.split('id="flowchart-frame-width"').length - 1, 1, p);
  }

  const flowPage = spawnSync("bash", [RENDER, join(repo, "flowchart", "demo.simple.gather.workflow.json")], {
    encoding: "utf8", cwd: home, env: { PATH: process.env.PATH, HOME: home, ARCHIFY_DIR: archify },
  });
  assert.equal(flowPage.status, 1);
  assert.match(flowPage.stderr, /render its product from <name>\.simple\.workflow\.json/);
});

test("the tabs page escapes the title; the width script goes in once, before </body>", () => {
  const html = tabsPage({ meta: { title: 'Rosa <&> "surf"' } }, "rosa");
  assert.match(html, /<title>Rosa &lt;&amp;&gt; &quot;surf&quot;<\/title>/);
  assert.match(html, /src="rosa\.simple\.html"/);
  assert.match(tabsPage({ meta: { title: "Pricing $& plans $' $$" } }, "rosa"), /<title>Pricing \$&amp; plans \$&#39; \$\$<\/title>/);
  const once = withWidthScript("<html><body><p>x</p></body></html>");
  assert.ok(once.indexOf('id="flowchart-frame-width"') < once.indexOf("</body>"));
  assert.equal(withWidthScript(once), once);
});
