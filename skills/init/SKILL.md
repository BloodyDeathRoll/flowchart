---
name: init
description: Start a living flowchart for a new product from its plan, before any code exists. Use when the user starts a new product, asks to "start the flowchart", "map the plan", or "init flowchart" on a repo with a plan and little or no code.
---

# Start a flowchart from a plan

Turn a product's plan into its first model, `flowchart/<name>.workflow.json`,
and render it to `flowchart/<name>.html`. Later code changes update this same
model.

## Before you start

Read these two files in full. They are the contract for every model:

- `${CLAUDE_PLUGIN_ROOT}/references/model.md`: where the model lives, its
  format, and how a model from a plan differs from one traced from code.
- `${CLAUDE_PLUGIN_ROOT}/references/content-rules.md`: what goes in each box,
  gate, failure, arrow and card.

## Steps

1. **Find the plan.** Use the path the user gave. Otherwise look for
   `docs/PLAN.md`, `PLAN.md` or `docs/*plan*.md`. If more than one could be
   the plan, or none, ask the user which file to use. Use `README.md` only
   after the user confirms it is the plan.
2. **Pick `<name>`:** the product's short name in lower-case letters, digits
   and hyphens. Use the name the plan uses; if it gives none, ask the user.
   If `flowchart/<name>.workflow.json` already exists, stop and ask the user:
   this skill starts a model, it does not replace one.
3. **Read the plan in full.** List what it says about: what starts the
   product, its stages in order, what comes in and goes out, who decides
   (these become gates), what can fail and where it lands (these become
   failure nodes), and what runs each stage (the runtime pill).
4. **Write the model** at `flowchart/<name>.workflow.json`, creating the
   `flowchart/` folder if needed:
   - No `meta.repository` and no `sources`: nothing is built yet.
   - `meta.subtitle`: `Nothing built yet; names are the planned ones in <plan path>.`
   - Every box, gate, failure and rule card comes from a line in the plan. Do
     not invent a component, a number or a failure path the plan does not
     name. If the plan is silent on something, leave it out.
   - Use the plan's own names for components, files and commands.
5. **Render:**

   ```sh
   bash "${CLAUDE_PLUGIN_ROOT}/scripts/render.sh" flowchart/<name>.workflow.json
   ```

   If it fails, read the message. Flowchart's own rule failures name the node
   and the rule. Archify's layout failures end in `Fix:` with the change to
   make. Change only what the message names, keep every box and label, and
   render again. Stop and report when the same failure survives two fixes, or
   after five renders in all.
   If Archify is missing or too old, tell the user how to install it
   (the message says how) and stop.
6. **Report** in a few lines: the model and page paths, the number of
   stations, gates and failures, and what the plan left out or left unclear.
   Do not commit unless the user asks; remind the user to
   commit the model and its page together.
