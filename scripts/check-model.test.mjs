import { test } from "node:test";
import assert from "node:assert/strict";
import { checkModel, checkContent } from "./check-model.mjs";

const cards = [1, 2, 3, 4].map((i) => ({ dot: "slate", title: `rule ${i}`, items: ["a", "b"] }));
// A model from a plan: four cards and a subtitle, no nodes yet.
const ok = {
  schema_version: 2,
  diagram_type: "workflow",
  meta: { output: "rosa.html", subtitle: "Nothing built yet; names from docs/PLAN.md" },
  cards,
};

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
  const doc = { ...ok, schema_version: 1, diagram_type: "architecture", meta: { ...ok.meta, output: "x.html" } };
  const problems = checkModel("rosa.workflow.json", doc);
  assert.equal(problems.length, 3);
  assert.match(problems[2], /meta\.output must be "rosa\.html"/);
});

test("a missing meta is reported, not thrown", () => {
  const problems = checkModel("rosa.workflow.json", { schema_version: 2, diagram_type: "workflow", cards });
  assert.deepEqual(problems, [
    'rosa.workflow.json: meta.output must be "rosa.html"',
    "rosa.workflow.json: a model from a plan needs meta.subtitle saying nothing is built yet and naming the plan",
  ]);
});

test("a model that is not a JSON object is reported, not thrown", () => {
  for (const doc of [null, [], 3, "x"]) {
    assert.deepEqual(checkModel("rosa.workflow.json", doc), ["rosa.workflow.json: the model must be a JSON object"]);
  }
});

// A model traced from code, with one station, one gate and one failure.
function fromCode() {
  return {
    ...ok,
    meta: { output: "rosa.html", repository: { url: "https://github.com/o/r", revision: "a".repeat(40) } },
    lanes: [{ id: "human" }, { id: "run" }, { id: "drop", variant: "exception" }],
    nodes: [
      { id: "gate", lane: "human", label: "◆ Gate · merge", tag: "human", icon: "person", sources: [{ path: "a" }] },
      { id: "run", lane: "run", label: "run", tag: "python · run.py", sources: [{ path: "b" }] },
      { id: "fail", lane: "drop", label: "Failed", tag: "exit code", sources: [{ path: "c" }] },
    ],
    edges: [
      { from: "gate", to: "run", role: "branch" },
      { from: "run", to: "fail", role: "error" },
    ],
  };
}

test("a model traced from code that follows the rules passes", () => {
  assert.deepEqual(checkContent("m", fromCode()), []);
});

test("from code, every node needs sources", () => {
  const doc = fromCode();
  delete doc.nodes[1].sources;
  assert.deepEqual(checkContent("m", doc), ['m: node "run" has no sources']);
});

test("from a plan, nodes need no sources", () => {
  const doc = fromCode();
  doc.meta = ok.meta;
  for (const n of doc.nodes) delete n.sources;
  assert.deepEqual(checkContent("m", doc), []);
});

test("every node needs a tag", () => {
  const doc = fromCode();
  doc.nodes[1].tag = " ";
  assert.deepEqual(checkContent("m", doc), ['m: node "run" has no tag (runtime pill)']);
});

test("a gate needs tag human and icon person", () => {
  const doc = fromCode();
  doc.nodes[0].tag = "bash";
  assert.deepEqual(checkContent("m", doc), [
    'm: node "gate" is a gate: tag must be "human" (or "planned · human") and icon "person"',
  ]);
});

test("a failure node needs an incoming error edge", () => {
  const doc = fromCode();
  doc.edges[1].role = "main";
  assert.deepEqual(checkContent("m", doc), ['m: node "fail" is in an exception lane but has no incoming error edge']);
});

test("an error edge must end in an exception lane", () => {
  const doc = fromCode();
  doc.edges.push({ from: "gate", to: "run", role: "error" });
  assert.deepEqual(checkContent("m", doc), ['m: error edge "gate" -> "run" must end in an exception lane']);
});

test("exactly four rules cards", () => {
  const doc = fromCode();
  doc.cards = cards.slice(0, 3);
  assert.deepEqual(checkContent("m", doc), ["m: needs exactly 4 rules cards"]);
});

test("null entries in lanes, nodes and edges are skipped, not thrown", () => {
  const doc = fromCode();
  doc.lanes.push(null);
  doc.nodes.push(null);
  doc.edges.push(null);
  assert.deepEqual(checkContent("m", doc), []);
});

test("repository: null counts as a model from a plan", () => {
  const doc = fromCode();
  doc.meta = { output: "rosa.html", repository: null };
  for (const n of doc.nodes) delete n.sources;
  assert.match(checkContent("m", doc)[0], /needs meta\.subtitle/);
});

test("missing cards or five cards fail the four-cards rule", () => {
  for (const c of [undefined, [...cards, cards[0]]]) {
    const doc = fromCode();
    doc.cards = c;
    assert.deepEqual(checkContent("m", doc), ["m: needs exactly 4 rules cards"]);
  }
});

test("from code, a box not built yet needs no sources if its tag starts with planned", () => {
  const doc = fromCode();
  delete doc.nodes[1].sources;
  doc.nodes[1].tag = "planned · python · run.py";
  assert.deepEqual(checkContent("m", doc), []);
});

test("a planned box must not cite sources", () => {
  const doc = fromCode();
  doc.nodes[1].tag = "planned · python · run.py";
  assert.deepEqual(checkContent("m", doc), ['m: node "run" cites sources but its tag says it is not built yet']);
});

test("a gate not built yet is tagged planned · human", () => {
  const doc = fromCode();
  delete doc.nodes[0].sources;
  doc.nodes[0].tag = "planned · human";
  assert.deepEqual(checkContent("m", doc), []);
});

test("product pages say it in plain words; single models keep code names", async () => {
  const { checkModel } = await import("./check-model.mjs");
  const page = (labels, extra = {}) => ({
    schema_version: 2, diagram_type: "workflow", meta: { output: "demo.simple.gather.html", subtitle: "plan", parentHref: "demo.simple.html" },
    lanes: [{ id: "l", label: "Every 6 hours" }], edges: [],
    nodes: labels.map((label, i) => ({ id: `n${i}`, lane: "l", col: i, type: "backend", label, sublabel: "plain" })), ...extra,
  });
  const plain = ["NOAA GFS-Wave", "Check accuracy against buoys", "Every spot, 0–100 per hour", "GFS-Wave + ECMWF, 50/50",
    "rosa.surf spot pages", "Less / More", "Works on iOS and Android", "Taste games (beta)", "Google sign-in",
    "YouTube cams", "OpenAI and GitHub", "WhatsApp alerts", "Built with Next.js and Node.js", "Download the model(s)",
    "Android/iOS/Web", "Mon/Tue/Wed", "Open 24/7/365", "Step 1 - then step 2"];
  assert.deepEqual(checkModel("x/demo.simple.gather.workflow.json", page(plain)), []);

  for (const [label, kind] of [
    ["write_spot_json", "snake_case"], ["injectStretchPick", "camelCase"], ["after() runs", "call"],
    ["vercel deploy --prebuilt", "flag"], ["publish.sh", "file name"], ["src/app/play", "path"], ["the `rec4` key", "backticks"],
  ]) {
    const problems = checkModel("x/demo.simple.gather.workflow.json", page([label]));
    assert.ok(problems.some((p) => p.includes("plain words") && p.includes(kind)), `${label}: ${problems.join("\n")}`);
  }
  const both = checkModel("x/demo.simple.gather.workflow.json", page(["run_all() in cli.py"]));
  assert.equal(both.filter((p) => /plain words/.test(p)).length, 3, `every problem in a label is reported at once:\n${both.join("\n")}`);
  const edge = page(["A", "B"], { edges: [{ from: "n0", to: "n1", label: "skill.json" }] });
  assert.ok(checkModel("x/demo.simple.gather.workflow.json", edge).some((p) => /edge "n0" -> "n1" has a file name/.test(p)));

  const single = page(["write_spot_json"]);
  single.meta = { output: "demo.html", subtitle: "plan" };
  assert.ok(!checkModel("x/demo.workflow.json", single).some((p) => /plain words/.test(p)), "a single model keeps code names");
});
