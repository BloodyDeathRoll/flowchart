#!/usr/bin/env node
// A product drawn in full (references/model.md, "Pages"): an overview with one
// box per flow, and for each flow a Simple page and an Advanced page.
//
//   flowchart/<name>.simple.workflow.json            overview -> <name>.simple.html
//   flowchart/<name>.simple.<flow>.workflow.json     Simple page of one flow
//   flowchart/<name>.advanced.<flow>.workflow.json   Advanced page of one flow
//   flowchart/<name>.advanced.html                   the overview again, linking to the Advanced pages
//
//   node scripts/product.mjs pages <overview>       prints every model of the product, overview first
//   node scripts/product.mjs advanced <overview> <out.workflow.json>
//                                                    writes the Advanced overview model
//   node scripts/product.mjs tabs <overview> <out dir>
//                                                    once every page is rendered into <out dir>:
//                                                    writes <name>.html, the two views as tabs, and
//                                                    adds the shared-width script to each page
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

const SLUG = "[a-z0-9][a-z0-9-]*";
// "<name>", "<name>.simple", "<name>.simple.<flow>", "<name>.advanced.<flow>"
export const PAGE = new RegExp(`^(${SLUG})(?:\\.(simple|advanced)(?:\\.(${SLUG}))?)?$`);

// { name, view: "simple" | "advanced" | undefined, flow } for a model file, or null.
export function pageOf(path) {
  const base = basename(path);
  if (!base.endsWith(".workflow.json")) return null;
  const m = base.slice(0, -".workflow.json".length).match(PAGE);
  if (!m || (m[2] === "advanced" && !m[3])) return null; // the Advanced overview has no model of its own
  return { name: m[1], view: m[2], flow: m[3] };
}

const drill = (n) => (Array.isArray(n.drilldowns) ? n.drilldowns : n.href ? [{ href: n.href }] : []);

// The flows the overview links to, in box order: [{ node, flow }]
export function flowsOf(overview, name) {
  const re = new RegExp(`^${name.replace(/[-]/g, "\\-")}\\.simple\\.(${SLUG})\\.html$`);
  return (overview.nodes || []).flatMap((n) =>
    drill(n).map((d) => (typeof d.href === "string" ? d.href.split(/[?#]/)[0].match(re) : null)).filter(Boolean).slice(0, 1).map((m) => ({ node: n, flow: m[1] })));
}

// Problems with the product's pages and their links, given the overview's path and model.
export function checkProduct(overviewPath, overview, read = (p) => JSON.parse(readFileSync(p, "utf8")), exists = existsSync, list = readdirSync) {
  const { name } = pageOf(overviewPath);
  const dir = dirname(overviewPath);
  const file = basename(overviewPath);
  const problems = [];
  const flows = flowsOf(overview, name);
  const linked = new Set(flows.map((f) => f.node.id));
  for (const n of overview.nodes || []) {
    if (!linked.has(n.id)) problems.push(`${file}: box "${n.id}" is a flow, so it must link to its Simple page "${name}.simple.<flow>.html"`);
  }
  const seen = new Set();
  for (const { node, flow } of flows) {
    if (seen.has(flow)) problems.push(`${file}: two boxes link to the flow "${flow}"`);
    seen.add(flow);
    for (const [view, parent] of [["simple", `${name}.simple.html`], ["advanced", `${name}.advanced.html`]]) {
      const p = join(dir, `${name}.${view}.${flow}.workflow.json`);
      if (!exists(p)) { problems.push(`${file}: box "${node.id}" needs ${basename(p)}`); continue; }
      let m;
      try { m = read(p); } catch (e) { problems.push(`${basename(p)}: ${e.message}`); continue; }
      if (m?.meta?.parentHref !== parent) problems.push(`${basename(p)}: meta.parentHref must be "${parent}", the overview it opens from`);
      // a product is drawn from code or from a plan as a whole, at one commit
      if (Boolean(m?.meta?.repository) !== Boolean(overview.meta?.repository)) {
        problems.push(`${basename(p)}: ${overview.meta?.repository ? "the overview cites code, so this page needs meta.repository too" : "the overview is drawn from a plan, so this page cannot cite code"}`);
      }
    }
  }
  // a flow page no overview box links to: left behind by a renamed or removed flow
  for (const f of list(dir)) {
    const pg = pageOf(f);
    if (pg?.name === name && pg.flow && !seen.has(pg.flow)) problems.push(`${f}: no overview box links to the flow "${pg.flow}"; link it or delete the page`);
  }
  return problems;
}

// Every model of the product, overview first, then each flow's Simple and Advanced page.
export function pagesOf(overviewPath, overview) {
  const { name } = pageOf(overviewPath);
  const dir = dirname(overviewPath);
  return [overviewPath, ...flowsOf(overview, name).flatMap(({ flow }) =>
    ["simple", "advanced"].map((v) => join(dir, `${name}.${v}.${flow}.workflow.json`)))];
}

// The Advanced overview: the same diagram, its links pointing at the Advanced pages.
export function advancedOverview(overview, name) {
  const m = JSON.parse(JSON.stringify(overview));
  const simple = `${name}.simple.`;
  for (const n of m.nodes || []) {
    if (Array.isArray(n.drilldowns)) n.drilldowns = n.drilldowns.map((d) => (typeof d?.href === "string" ? { ...d, href: d.href.replace(simple, `${name}.advanced.`) } : d));
    if (typeof n.href === "string") n.href = n.href.replace(simple, `${name}.advanced.`);
  }
  m.meta.output = `${name}.advanced.html`;
  return m;
}

const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// The tabs page: Simple and Advanced side by side, sharing one width.
export function tabsPage(overview, name) {
  return readFileSync(join(HERE, "tabs.html"), "utf8")
    // function replacers: a "$&" or "$'" in a title is text, not a replacement pattern
    .replace("{{title}}", () => escapeHtml(overview.meta?.title || name))
    .replace("{{simple}}", () => `${name}.simple.html`)
    .replace("{{advanced}}", () => `${name}.advanced.html`);
}

// A rendered page with the shared-width script, once, before </body>.
export function withWidthScript(html) {
  if (html.includes('id="flowchart-frame-width"')) return html;
  const script = readFileSync(join(HERE, "frame-width.html"), "utf8");
  const i = html.lastIndexOf("</body>");
  return i < 0 ? html + script : html.slice(0, i) + script + html.slice(i);
}

// Writes <out>/<name>.html and adds the width script to every page of the product.
export function writeTabs(overviewPath, overview, out) {
  const { name } = pageOf(overviewPath);
  const pages = [`${name}.simple.html`, `${name}.advanced.html`,
    ...pagesOf(overviewPath, overview).slice(1).map((p) => basename(p, ".workflow.json") + ".html")];
  for (const p of pages) writeFileSync(join(out, p), withWidthScript(readFileSync(join(out, p), "utf8")));
  writeFileSync(join(out, `${name}.html`), tabsPage(overview, name));
  return join(out, `${name}.html`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, overviewPath, out] = process.argv.slice(2);
  const page = overviewPath && pageOf(overviewPath);
  if (!page || page.view !== "simple" || page.flow) {
    console.error("usage: product.mjs pages|advanced|tabs flowchart/<name>.simple.workflow.json [out]");
    process.exit(2);
  }
  const overview = JSON.parse(readFileSync(overviewPath, "utf8"));
  if (cmd === "pages") console.log(pagesOf(overviewPath, overview).join("\n"));
  else if (cmd === "advanced" && out) writeFileSync(out, JSON.stringify(advancedOverview(overview, page.name)));
  else if (cmd === "tabs" && out) console.log(writeTabs(overviewPath, overview, out));
  else { console.error("usage: product.mjs pages|advanced|tabs <overview> [out]"); process.exit(2); }
}
