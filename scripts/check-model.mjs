#!/usr/bin/env node
// Checks a model file against Flowchart's own rules (references/model.md).
// Archify's validator covers the schema, layout and sources when it renders.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGE, checkProduct, pageOf } from "./product.mjs";

export function checkModel(path, doc) {
  const problems = [];
  const file = basename(path);
  if (!file.endsWith(".workflow.json")) {
    return [`${file}: the file name must end in .workflow.json`];
  }
  if (doc === null || typeof doc !== "object" || Array.isArray(doc)) {
    return [`${file}: the model must be a JSON object`];
  }
  const name = file.slice(0, -".workflow.json".length);
  const page = pageOf(path);
  if (!PAGE.test(name)) {
    problems.push(`${file}: the name "${name}" must be lower case letters, digits and hyphens, or a page name: <name>.simple, <name>.simple.<flow>, <name>.advanced.<flow>`);
  } else if (!page) {
    problems.push(`${file}: the Advanced overview is rendered from <name>.simple.workflow.json; it has no model of its own`);
  }
  if (doc.schema_version !== 2) problems.push(`${file}: schema_version must be 2`);
  if (doc.diagram_type !== "workflow") problems.push(`${file}: diagram_type must be "workflow"`);
  if (doc.meta?.output !== `${name}.html`) {
    problems.push(`${file}: meta.output must be "${name}.html"`);
  }
  // Simple pages are written for people (P5-4); the content rules below are for the detailed views.
  if (page?.view === "simple") problems.push(...checkSources(file, doc));
  else problems.push(...checkContent(file, doc));
  if (page?.view === "simple" && !page.flow) problems.push(...checkProduct(path, doc));
  return problems;
}

// Every box of a model traced from code cites its code, unless it is planned.
function checkSources(file, doc) {
  if (!doc.meta?.repository) return doc.meta?.subtitle ? [] : [`${file}: a model from a plan needs meta.subtitle saying nothing is built yet and naming the plan`];
  return (Array.isArray(doc.nodes) ? doc.nodes : [])
    .filter((n) => n && typeof n === "object" && !(Array.isArray(n.sources) && n.sources.length) && !(typeof n.tag === "string" && n.tag.startsWith(PLANNED)))
    .map((n) => `${file}: node "${n.id}" has no sources`);
}

// A box in a model traced from code that is not built yet (references/update.md).
export const PLANNED = "planned · ";

// The checked rules in references/content-rules.md.
export function checkContent(file, doc) {
  const problems = [];
  // Malformed entries are Archify's schema errors; skip them here instead of throwing.
  const objects = (xs) => (Array.isArray(xs) ? xs.filter((x) => x !== null && typeof x === "object") : []);
  const nodes = objects(doc.nodes);
  const edges = objects(doc.edges);
  const lanes = objects(doc.lanes);
  const exceptionLanes = new Set(lanes.filter((l) => l.variant === "exception").map((l) => l.id));
  const laneOf = new Map(nodes.map((n) => [n.id, n.lane]));
  const fromCode = Boolean(doc.meta?.repository);

  if (!fromCode && !doc.meta?.subtitle) {
    problems.push(`${file}: a model from a plan needs meta.subtitle saying nothing is built yet and naming the plan`);
  }
  for (const n of nodes) {
    const at = `${file}: node "${n.id}"`;
    const hasSources = Array.isArray(n.sources) && n.sources.length > 0;
    const planned = typeof n.tag === "string" && n.tag.startsWith(PLANNED);
    if (fromCode && !hasSources && !planned) problems.push(`${at} has no sources`);
    if (hasSources && planned) problems.push(`${at} cites sources but its tag says it is not built yet`);
    if (typeof n.tag !== "string" || n.tag.trim() === "") {
      problems.push(`${at} has no tag (runtime pill)`);
    }
    const isGate = typeof n.label === "string" && n.label.startsWith("◆ Gate · ");
    if (isGate && ((n.tag !== "human" && n.tag !== `${PLANNED}human`) || n.icon !== "person")) {
      problems.push(`${at} is a gate: tag must be "human" (or "${PLANNED}human") and icon "person"`);
    }
    if (exceptionLanes.has(n.lane) && !edges.some((e) => e.to === n.id && e.role === "error")) {
      problems.push(`${at} is in an exception lane but has no incoming error edge`);
    }
  }
  for (const e of edges) {
    if (e.role === "error" && !exceptionLanes.has(laneOf.get(e.to))) {
      problems.push(`${file}: error edge "${e.from}" -> "${e.to}" must end in an exception lane`);
    }
  }
  if (!Array.isArray(doc.cards) || doc.cards.length !== 4) {
    problems.push(`${file}: needs exactly 4 rules cards`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paths = process.argv.slice(2);
  if (paths.length === 0) {
    console.error("usage: check-model.mjs <name>.workflow.json ...");
    process.exit(2);
  }
  let failed = false;
  for (const path of paths) {
    let doc;
    try {
      doc = JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      console.error(`${path}: cannot read: ${e.message}`);
      failed = true;
      continue;
    }
    for (const p of checkModel(path, doc)) {
      console.error(p);
      failed = true;
    }
  }
  process.exit(failed ? 1 : 0);
}
