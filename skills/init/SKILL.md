---
name: init
description: Start a living flowchart of the whole product, every flow, from its plan, before any code exists. Use when the user starts a new product, asks to "start the flowchart", "map the plan", or "init flowchart" on a repo with a plan and little or no code.
---

# Start a flowchart from a plan

Turn a product's plan into its first flowchart of the whole product: every
flow the plan describes, not only the main one. The result is a set of pages in
`flowchart/` (`references/model.md`, "Pages"): an overview with one box per
flow, and for each flow a Simple page and an Advanced page.
`flowchart/<name>.html` shows both views as tabs. As code lands, updates turn
the planned boxes into boxes traced to code.

## Before you start

Read these two files in full. They are the contract for every page:

- `${CLAUDE_PLUGIN_ROOT}/references/model.md`: where the pages live, their
  format, and how pages from a plan differ from pages traced from code.
- `${CLAUDE_PLUGIN_ROOT}/references/content-rules.md`: what goes in each box,
  gate, failure, arrow and card, and the plain-language rules.

## Steps

1. **Find the plan.** Use the path the user gave. Otherwise look for
   `docs/PLAN.md`, `PLAN.md` or `docs/*plan*.md`. If more than one could be
   the plan, or none, ask the user which file to use. Use `README.md` only
   after the user confirms it is the plan.
2. **Pick `<name>`:** the product's short name in lower-case letters, digits
   and hyphens. Use the name the plan uses; if it gives none, ask the user.
   If any `flowchart/<name>.*` model already exists, stop and ask the user:
   this skill starts a flowchart, it does not replace one.
3. **Read the plan in full** and list its flows: every way the product will
   be used or run, start to end (a scheduled run, a user's path through a
   screen, sign-in, an admin tool, building the data it needs, publishing,
   learning from results). For each flow, list what starts it, its steps in
   order, what comes in and goes out, who decides (gates), what can fail and
   where it lands (failure nodes), and what runs each step (runtime pill).
   Give each flow a short name in lower-case letters, digits and hyphens.
4. **Write the pages** in `flowchart/` (`model.md`, "Pages"):
   - No `meta.repository` and no `sources` on any page: nothing is built yet.
   - Every page's `meta.subtitle` says `Nothing built yet; names are the planned ones in <plan path>.`
     The overview's subtitle first says, in one or two sentences, what the
     product is and when it runs.
   - **Overview, `<name>.simple.workflow.json`:** one box per flow, each
     linking (`drilldowns`) to `<name>.simple.<flow>.html`. List the
     main flow's box first in `nodes`; the Advanced tab opens on it.
   - **Simple page per flow, `<name>.simple.<flow>.workflow.json`:** the
     flow's steps in plain words, `meta.parentHref` `<name>.simple.html`.
   - **Advanced page per flow, `<name>.advanced.<flow>.workflow.json`:** every
     step, gate and failure, runtime pills and four rules cards, and no
     `meta.parentHref`.
   - The canvas is plain words on every page ("Written for people" in
     `content-rules.md`); the plan's own component, file and command names go
     in `explanation` and `tag`.
   - Every box, gate, failure and rule card comes from a line in the plan. Do
     not invent a flow, a component, a number or a failure path the plan does
     not name. If the plan is silent on something, leave it out.
5. **Render the product:**

   ```sh
   bash "${CLAUDE_PLUGIN_ROOT}/scripts/render.sh" flowchart/<name>.simple.workflow.json
   ```

   If it fails, read the message. Flowchart's own rule failures name the page,
   the node and the rule. Plain-language failures name the text to reword.
   Archify's layout failures end in `Fix:` with the change to make. Change
   only what the message names, keep every box, and render again. Stop and
   report when the same failure survives two fixes, or after eight renders in
   all. If Archify is missing or too old, tell the user how to install it
   (the message says how) and stop.
6. **Report** in a few lines: the page to open (`flowchart/<name>.html`), the
   flows, and what the plan left out or left unclear. Do not commit unless the
   user asks; remind the user to commit every file in `flowchart/` together.
