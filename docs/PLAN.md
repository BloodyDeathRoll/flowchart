# Flowchart — plan

Flowchart is a Claude Code plugin that keeps a living flowchart of a product:
every element of the product and how it runs. It starts with a new product or
learns an existing one, then stays in the background and updates the
flowchart with every code change. It is open source (MIT).

Status lives in GitHub Issues and the project board. This file holds the
decisions and the work packages. Decided on 2026-12-07 unless a line says
otherwise.

## 1. Product

- **Model in the repo:** one JSON file per product. Every flowchart change is
  a git diff that is reviewed with the code.
- **Skill `init`:** starts the model for a new product from its plan.
- **Skill `adopt`:** reads an existing codebase and generates the first
  flowchart.
- **Hook:** after each code change, updates only the affected nodes and
  renders again.
- **Output:** a standalone HTML page anyone can open. No account needed.
- **Content rules:** carried over from the `workflow-graph` skill. Every box
  traces to a file. Gates and failure paths are drawn.
- **Full coverage (decided 2026-12-08):** every part of the code is drawn,
  not only the main flow. Each part of the product is either drawn or named in
  a "not drawn, because" list, and a check fails when something is in
  neither.
- **Written for people:** plain language on the boxes; code names and file
  links only in the details. Two views: Simple (every flow as a stage, click
  a stage to see its steps) and Advanced (every step, with failure paths).

## 2. Architecture

### Decision: build on Archify, not Figma, not a new renderer

No tool found does the whole job. The gap is the lifecycle (start, adopt,
keep updated), not the drawing.

| Tool | Gives | Lacks |
|---|---|---|
| [Archify](https://github.com/tt-a1i/archify) (Apache-2.0) | Agent skill for Claude Code. Typed JSON diagram source with validators. Workflow diagram type. Nodes linked to source. Standalone HTML output. | No updater that runs on every code change. |
| [CodeBoarding](https://github.com/CodeBoarding/CodeBoarding) (MIT) | Learns an existing repo. Incremental updates. GitHub Action on push. | Component structure only, no run-order flow. No Claude skill. |
| [LikeC4](https://github.com/likec4/likec4) (MIT) | Text model in git. Ordered step views. MCP server. Static site. | No generator from code. |
| Figma (current rosa setup) | Rich canvas. | Full frame redraw for any structural change. Other devs need a Figma account and our file. |

### Parts

| Part | Role |
|---|---|
| Plugin manifest | Ships the skills and the hook as one Claude Code plugin. |
| Model file | Archify-format JSON per product, stored in the product repo. |
| `init` skill | Plan to first model. |
| `adopt` skill | Codebase to first model. |
| Update hook | Code change to changed nodes only. |
| Renderer | Archify. Not forked. |

## 3. Open points

| # | Point | Decide by |
|---|---|---|
| O1 | ~~Can Archify's workflow type express our gates, dropped spurs and runtime pills?~~ Decided 2026-12-07: yes, use it. Trial in `examples/rosa/`: the two-row loop, the return path, failure lanes, arrow labels and the rules cards render, and Archify checks every cited source line against the pinned commit. Limits: colour comes from 7 fixed node types, so gates are told apart by icon and title only, which is enough since colour is not a requirement; runtime pills (`tag`) show only when zoomed in; a box holds one short line, longer text goes in `explanation` and shows on focus; a failure box sits in an exception lane under its row, not attached to its station; the rules cards carry no source links, so Archify does not check their claims. Not tested: steps nested inside a station. | P0-2 |
| O2 | ~~How the plugin gets Archify.~~ Decided 2026-12-07: required install (Archify 3.3.5 or later as a skill). A pinned copy would add 26 MB to the plugin. | P0-1 |
| O3 | ~~Hook trigger.~~ Decided 2026-12-07: a Claude Code Stop hook at the end of each turn. It sees commits from anywhere and asks for `/flowchart:update` once per HEAD when a commit changed a file the model draws (`references/update.md`). A GitHub Action stays in section 5. | P3-1 |
| O4 | ~~Where the model file lives in a product repo, and its name.~~ Decided 2026-12-07: `flowchart/<name>.workflow.json`, rendered to `flowchart/<name>.html` (`references/model.md`). | P1-1 |

## 4. Phases and work packages

Each work package is one GitHub issue, with the id in its title. A phase is a
milestone.

### Phase 0 — Foundations

| Id | Work package |
|---|---|
| P0-1 | Plugin skeleton: Claude Code plugin manifest, MIT license, README; decide how Archify is installed (O2) |
| P0-2 | Archify trial on rosa: draw rosa's flow by hand in Archify's workflow type; record what it cannot express (O1) |
| P0-3 | CI: validate the plugin manifest and every example model on each pull request |

### Phase 1 — Model and rules

| Id | Work package |
|---|---|
| P1-1 | Model file: format, location and name in a product repo (O4); schema check |
| P1-2 | Content rules: port the `workflow-graph` rules (traceable boxes, gates, failure paths) into the skills |
| P1-3 | Render: model to standalone HTML through Archify, one command |

### Phase 2 — Start and adopt

| Id | Work package |
|---|---|
| P2-1 | `init` skill: new product plan to first model |
| P2-2 | `adopt` skill: existing codebase to first model |
| P2-3 | Adopt rosa: run `adopt` on rosa and compare with the hand-drawn P0-2 flowchart |

### Phase 3 — Live updates

| Id | Work package |
|---|---|
| P3-1 | Update hook: pick the trigger (O3) and wire it |
| P3-2 | Incremental update: map changed files to nodes, change only those nodes |
| P3-3 | Drift check: flag boxes whose source file moved or was deleted |

### Phase 4 — Release

| Id | Work package |
|---|---|
| P4-1 | Docs and examples: install, `init`, `adopt`, hook, one example product |
| P4-2 | Publish: plugin marketplace entry and a tagged release |
| P4-3 | Turn on and off per project: installed once per user and off by default; `enable` / `disable` at project scope turns it on and off in one project |

### Phase 5 — Full coverage

Found on 2026-12-08: `adopt` drew only the main runtime loop, so Rosa's
spot seeding and WTW's taste games were missing, and no check noticed.

Order: P5-1, then P5-2. P5-3 to P5-5 can run beside them. P5-6 needs P5-1
to P5-5, P5-7 needs P5-1 and P5-2, and P5-8 comes last.

| Id | Work package |
|---|---|
| P5-1 | Inventory: a script (no AI) lists every part of a product, one entry per part (a cron line, a route handler, a CLI command, a page, a script, a tool, a worker, a hook, a runbook or playbook doc), each with its file and line. Detection is rules per ecosystem; an empty inventory, or a stack it doesn't recognise, fails instead of passing at 0 of 0 |
| P5-2 | Coverage check: every inventory entry is cited by a box at its own file and line (a box citing a file covers only the entries it cites), or named in `flowchart/<name>.coverage.json` with a non-empty reason. Entry lines that only moved are re-pinned by the update script (P3-2), like box citations; a coverage entry whose part no longer exists fails. The check fails otherwise and the page shows "N of M parts drawn"; runs in `render.sh` and CI |
| P5-3 | Model for the whole product: one overview with every flow as a stage, one page per flow, linked both ways |
| P5-4 | Plain language: content rules for human-readable labels; code names and file links only in a box's details |
| P5-5 | Simple and Advanced tabs: `flowchart/<name>.html` opens on two tabs, Simple (the overview and its stage pages) and Advanced (one detailed page per flow), at the same width. It must work opened from disk: Chrome blocks one local page from reading another, so the pages share their width by message |
| P5-6 | `adopt` and `init` draw every flow, not one, and pass the coverage check |
| P5-7 | The update hook flags a commit that adds a part not yet drawn |
| P5-8 | Acceptance: re-adopt Rosa and WTW; the coverage check passes, including Rosa's spot seeding and WTW's taste games; the tabs page works opened from disk in Firefox and Chrome |

## 5. Later

- Other agents than Claude Code (Archify already supports several).
- A GitHub Action that posts the flowchart diff on each pull request.
