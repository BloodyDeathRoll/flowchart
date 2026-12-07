#!/usr/bin/env node
// Checks a model file against Flowchart's own rules (references/model.md).
// Archify's validator covers the schema, layout and sources when it renders.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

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
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    problems.push(`${file}: the name "${name}" must be lower case letters, digits and hyphens`);
  }
  if (doc.schema_version !== 2) problems.push(`${file}: schema_version must be 2`);
  if (doc.diagram_type !== "workflow") problems.push(`${file}: diagram_type must be "workflow"`);
  if (doc.meta?.output !== `${name}.html`) {
    problems.push(`${file}: meta.output must be "${name}.html"`);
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
