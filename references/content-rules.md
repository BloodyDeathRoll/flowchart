# Content rules

How to fill a model so the flowchart shows **how the product actually runs**:
what feeds it, what it does in what order, who decides, what it emits, and
what happens when it fails. Carried over from the `workflow-graph` skill and
mapped onto Archify's workflow fields.

`scripts/check-model.mjs` enforces the rules marked **(checked)**. The rest
need judgement.

## The one rule

**Every box must be traceable to a file you read.** People trust and act on this
diagram.

- From code: every node has `sources` (file and line, up to 3). Archify checks
  each cited line against the pinned commit. **(checked)** The one exception
  is a box from the plan that is not built yet: no `sources`, and its `tag`
  starts with `planned · ` (see `update.md`). A planned box cites nothing.
  **(checked)**
- From a plan: no `meta.repository`, no `sources`, and `meta.subtitle` says
  that nothing is built yet and names the plan file. **(checked)**
- If you cannot find something, leave it out and say so in `meta.subtitle`.
- Numbers (caps, thresholds, windows, schedules) come from the file that sets
  them, not from prose about it. A README is a hypothesis; the config is the
  fact. Cite the file that holds the number.

## Written for people

The pages of a product drawn in full (`model.md`, "Pages") are read by people
who do not know the code. On every Simple and Advanced page:

- **Plain words on the canvas.** Box labels and sublabels, lane names, arrow
  labels and rules cards say what happens in everyday words:
  `Download the forecasts`, `Check accuracy against buoys`,
  `Every spot, 0–100 per hour`. Product and service names are fine
  (`NOAA GFS-Wave`, `Vercel`, `Google sign-in`). **(checked)**
- **Code names only in the details.** File names, function and variable
  names, commands and flags go in `explanation`, `tag` and `sources`, which
  show when a box is opened. The check rejects, on the canvas: backticks,
  `snake_case`, `camelCase` identifiers, calls like `run()`, flags like
  `--prebuilt`, file names like `cli.py`, and paths like `src/app/play`.
  **(checked)**
- **Name every model.** The Gather or Download box names each model or data
  source it uses, or each gets its own box. A reader must find "what models
  run" without opening anything.
- **Say what it is first.** The overview's `meta.subtitle` opens with one or
  two sentences on what the product is and when it runs.

Simple pages show the flow only: one box per step, no runtime pills, no
failure rows. They need no `tag` or rules cards. Advanced pages keep every
rule below, with plain words on the canvas: gates, failure rows, runtime
pills and four rules cards.

A single `<name>.workflow.json` (one model, not pages) keeps the rules below
as they are, code names included.

## Boxes

- **A box is a noun with a job.** On a single-model diagram, `label` is the
  component name from the code or plan (`publish.sh`, `quota guard`,
  `write_spot_json`), not a category. On product pages it is plain words
  (see above).
- **`sublabel` says the mechanism or the number** in one short line:
  `rosa-data, max-age 300` beats `deploys data`.
- **Name the guarantee** when there is one: idempotent, never auto-publishes,
  non-fatal, max 2 rounds.
- **Longer text goes in `explanation`** (up to 1200 characters). It shows when
  the box is focused, not on the canvas.
- **Runtime pill:** every node has a `tag` naming what runs it: the prompt,
  script or skill, never the role. `claude -p · /ig-plan`,
  `python · score.py · no LLM`, `bash · publish.sh`. **(checked)**

## Gates

One per real human decision, including recurring manual rounds.

- `label` starts with `◆ Gate · `, followed by the decision. **(checked)**
- `tag` is `human` (`planned · human` for a gate not built yet), and `icon`
  is `person`. **(checked)**
- Put gates in their own lane (for example `Human`) so they read apart from
  the stations.

## Failures

One per exception state the code actually has (`Skipped · exit 3`,
`Needs input`, `Manual handoff`). Not one per thing that could go wrong.

- Failure nodes live in a lane with `variant: "exception"`, directly under the
  row of the station they come from, in the same column.
- Every node in an exception lane has at least one incoming edge with
  `role: "error"`, and every `error` edge ends in an exception lane.
  **(checked)**
- `label` names the state, `sublabel` what happens next (`admin alert, old data
  serves`), `tag` the mechanism (`exit code`, `trap on_fail`, `state machine`).

## Arrows

- **The label is the artefact or verdict that travels**: `skill.json`,
  `exit 4`, `VERDICT: APPROVED`, `webhooks`. Not a verb.
- `role`: `main` for the happy path, `error` into a failure, `return` for the
  loop back to an earlier station, `branch` for a side input such as a gate.

## Shape

- **Two-row loop** (default): row 1 left to right, row 2 right to left beneath
  it, one `return` edge from the last station back to the planning station.
  Use it for anything where the next run is smarter: scheduled runs, agent
  loops, pipelines with feedback.
- **One-way pipeline**: a single row when data flows one way.
- A lane is a row with columns `0` to `5`. With more than about 12 stations,
  fold steps into one box rather than adding a row.
- `mainPath` lists row 1 only: Archify rejects a `mainPath` that moves right to
  left.
- Render with `meta.quality_profile` unset (`standard`). `showcase` rejects
  the small sublabel text these boxes need.

## Rules cards

Exactly four `cards` **(checked)**: the guarantees people open the diagram to
check, each with a short title and two `items`. Cards carry no source links,
so Archify does not check their claims: verify each one against the code
before writing it.
