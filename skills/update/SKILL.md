---
name: update
description: Bring a product's living flowchart up to date with the code after commits, changing only the boxes the commits touched. Use when the flowchart hook reports the model is behind HEAD, or when the user asks to "update the flowchart", "sync the flowchart" or "refresh the diagram".
---

# Update the flowchart

Bring the flowchart in `flowchart/` from its pinned commit to `HEAD`,
changing only what the commits touched, and render it again. The flowchart is
one model, `<name>.workflow.json`, or a product's pages
(`references/model.md`, "Pages"): then every page is updated to the same
commit, and the product is rendered from its overview.

## Before you start

Read `${CLAUDE_PLUGIN_ROOT}/references/update.md` in full, and
`${CLAUDE_PLUGIN_ROOT}/references/content-rules.md` if you will add boxes.

## Steps

1. **Find the models.** Every `flowchart/*.workflow.json` in the repo. If
   there is none, tell the user to run `/flowchart:init` or `/flowchart:adopt`
   and stop. For a product's pages, run steps 2 to 4 (see what changed,
   apply the line moves, review) on every page, so all of them reach the
   same commit. The coverage file is not a page and has no pin.
2. **See what changed:**

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/scripts/changes.mjs" flowchart/<name>.workflow.json
   ```

   - `current` or `ahead`: say so and stop. `ahead` means the checkout is
     older than the model; never move the model back.
   - `missing`: the pinned commit is not in this repo. Suggest
     `git fetch`; if it is gone for good, suggest `/flowchart:adopt` again.
     Stop.
   - `plan`: if no code for the flow exists yet, say so and stop. Otherwise
     follow "From a plan to code" in `update.md`, then go to step 5.
   - `behind` or `diverged`: go on.
3. **Apply the line moves:**

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/scripts/changes.mjs" flowchart/<name>.workflow.json --apply
   ```

   This pins the model to `HEAD`. Its `review` list holds the boxes left to
   you.
4. **Review.** For each box in `review`, the diff of each file in
   `citedChanged`, and the files in `other`, follow "Reviewing a box" in
   `update.md`. Read every file at `HEAD` before you
   cite it. Do not touch boxes that are not in `review`, except to wire in a
   new box. Planned boxes whose code has now landed lose the `planned · `
   prefix and gain `sources`.
5. **Render:**

   ```sh
   bash "${CLAUDE_PLUGIN_ROOT}/scripts/render.sh" flowchart/<name>.workflow.json
   ```

   For a product, render once from its overview:
   `flowchart/<name>.simple.workflow.json`. A new flow gets a box on the
   overview and its Simple and Advanced pages (`model.md`, "Pages"), written
   and cited as in step 6 of
   `${CLAUDE_PLUGIN_ROOT}/skills/adopt/SKILL.md`.

   Fix failures as the message says. A coverage failure names a new part of
   the product: draw it in a box, citing its file and line, or add it to
   `flowchart/<name>.coverage.json` with a reason
   (`${CLAUDE_PLUGIN_ROOT}/references/coverage.md`); remove entries for parts
   that are gone. Stop and report when the same failure
   survives two fixes, or after eight renders in all.
6. **Report** in one or two lines: the commit range, boxes moved, changed,
   added and removed. Do not commit unless the user asks; remind the user to
   commit every file in `flowchart/` together.
