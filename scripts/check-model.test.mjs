import { test } from "node:test";
import assert from "node:assert/strict";
import { checkModel } from "./check-model.mjs";

const ok = { schema_version: 2, diagram_type: "workflow", meta: { output: "rosa.html" } };

test("a well-formed model passes", () => {
  assert.deepEqual(checkModel("flowchart/rosa.workflow.json", ok), []);
});

test("the file name must end in .workflow.json", () => {
  assert.match(checkModel("rosa.json", ok)[0], /must end in \.workflow\.json/);
});

test("the name must be lower case", () => {
  const doc = { ...ok, meta: { output: "Rosa.html" } };
  assert.match(checkModel("Rosa.workflow.json", doc)[0], /lower case/);
});

test("schema version, type and output are checked", () => {
  const doc = { schema_version: 1, diagram_type: "architecture", meta: { output: "x.html" } };
  const problems = checkModel("rosa.workflow.json", doc);
  assert.equal(problems.length, 3);
  assert.match(problems[2], /meta\.output must be "rosa\.html"/);
});

test("a missing meta is reported, not thrown", () => {
  const problems = checkModel("rosa.workflow.json", { schema_version: 2, diagram_type: "workflow" });
  assert.deepEqual(problems, ['rosa.workflow.json: meta.output must be "rosa.html"']);
});

test("a model that is not a JSON object is reported, not thrown", () => {
  for (const doc of [null, [], 3, "x"]) {
    assert.deepEqual(checkModel("rosa.workflow.json", doc), ["rosa.workflow.json: the model must be a JSON object"]);
  }
});
