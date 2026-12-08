---
name: adopt
description: Learn an existing codebase and draw its first living flowchart of the whole product, every flow, with every box traced to a file and line and every part of the code accounted for. Use when the user wants a flowchart of a product that already has code, asks to "adopt", "map this codebase", "flowchart this repo", or to start following an existing product.
---

# Adopt an existing product

Read the code and draw the whole product: every flow, not only the main one,
traced to the current commit. The result is a set of pages in `flowchart/`
(`references/model.md`, "Pages"): an overview with one box per flow, and for
each flow a Simple page written for people and an Advanced page with every
step and failure. `flowchart/<name>.html` shows both views as tabs. Every part
of the product is drawn, or listed as not drawn with a reason. Later code
changes update these same pages.

## Before you start

Read these files in full. They are the contract for every page:

- `${CLAUDE_PLUGIN_ROOT}/references/model.md`
- `${CLAUDE_PLUGIN_ROOT}/references/content-rules.md`
- `${CLAUDE_PLUGIN_ROOT}/references/coverage.md`

## Steps

1. **Freeze the commit.** From the repo root, run `git rev-parse HEAD`,
   `git remote get-url origin` and `git status --short`.
   - Without an `origin` remote, stop: Archify refuses source evidence from
     a repo without one. Ask the user to add one.
   - Remove any user name, password or token from an HTTPS origin, leaving
     the form `https://github.com/org/repo`. Keep an SSH origin
     (`git@host:...` or `ssh://...`) as it is and set
     `meta.repository.link_mode` to `"local-only"`. `model.md` lists every
     `meta.repository` field.
   - Archify reads cited files from the local git objects at `HEAD`, so an
     unpushed `HEAD` still renders; the page's links to the forge work once
     it is pushed. Say so in the report if `HEAD` is not on the remote
     (`git branch -r --contains HEAD` prints nothing).
   - Sources are checked against committed bytes at `HEAD`. For any path in
     `git status --short`, read it with `git show HEAD:<path>`, not from disk,
     and skip untracked files. Say which paths you skipped.
2. **Pick `<name>`:** the product's short name in lower-case letters, digits
   and hyphens, from its README or manifest. If any `flowchart/<name>.*`
   model already exists, stop and ask the user: this skill starts a
   flowchart, it does not replace one.
3. **List every part.** Run:

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/scripts/inventory.mjs" . --rev=HEAD --json
   ```

   This is the list of parts you must account for: crons, routes, pages,
   commands, scripts, tools, services, hooks, apps, skills and playbooks, each
   with its file and line. If it fails on a stack it has no rules for, stop
   and tell the user; do not draw a product the inventory cannot read.
4. **Group the parts into flows.** A flow is one way the product is used or
   runs, start to end: a scheduled run, what a user does on a screen, sign-in,
   a game, a tool someone runs by hand, building the data the product needs,
   publishing, learning from results. Every part belongs to a flow, or is
   genuinely not part of the product (a dev helper, a one-off fix, an
   experiment), which goes in the coverage file. Read the README, `CLAUDE.md`
   and the playbooks to find how people use the product, then confirm each
   flow in the code. Give each flow a short name in lower-case letters,
   digits and hyphens (`seed-spots`, `taste-games`).
5. **Trace each flow. Don't assume.** Draw from the code only: do not read
   the plugin's example models (`${CLAUDE_PLUGIN_ROOT}/examples/`) or any
   other flowchart of this product. For a large repo, hand each flow to its
   own agent, in parallel, with its list of parts, and read what they find
   against the code yourself.

   | Question | Where to look |
   |---|---|
   | What is this? | `README*`, `CLAUDE.md`, `docs/PLAN.md`, the manifest |
   | What starts it? | the flow's parts: cron lines, routes, commands, pages |
   | What is enabled? | the config or registry the docs point to; read it, never trust prose about it |
   | What are the steps? | the runner or handler, in call order |
   | What comes in and goes out? | API clients, fetchers, models, writers, deploy targets |
   | Who decides? | approvals, review pages, flags, manual steps: these become gates |
   | What fails, and where does it land? | exit codes, traps, retry, handoff, rejected states: these become failure nodes |
   | What runs each step? | the invocation: `claude -p`, a script, a cron line: the runtime pill |

6. **Write the pages** in `flowchart/` (`model.md`, "Pages"), all with the
   same `meta.repository`: `url` = the clean origin URL, `revision` = the
   full `HEAD` SHA, `provider` when the host is GitHub, Gitee or GitLab.
   - **Overview, `<name>.simple.workflow.json`:** `meta.subtitle` opens with
     one or two sentences on what the product is and when it runs. One box
     per flow, in the order a person meets them, with arrows for what passes
     between flows. Each box links (`drilldowns`) to `<name>.simple.<flow>.html`.
     List the main flow's box first in `nodes`: the flow the product exists
     for. The Advanced tab opens on it.
   - **Simple page per flow, `<name>.simple.<flow>.workflow.json`:** the
     flow's steps in plain words, one box per step, `meta.parentHref`
     `<name>.simple.html`. No runtime pills, failure rows or cards.
   - **Advanced page per flow, `<name>.advanced.<flow>.workflow.json`:** every
     step, gate and failure of the flow, with runtime pills and four rules
     cards (`content-rules.md`), and no `meta.parentHref`.
   - On every page, the canvas is plain words ("Written for people" in
     `content-rules.md`). Code names go in `explanation`, `tag` and
     `sources`. Name every model and data source on the canvas.
   - Every box cites its code: up to three `sources`. To draw a part, cite it
     the way `coverage.md` says (its own line, any line of its file, or any
     file in its folder), and use the other sources for the code that does
     the work. Open each file and read the line before you cite it.
   - **Coverage file, `<name>.coverage.json`:** only the parts that are not
     part of the product, each with a reason a reader can check. A part that
     matters to how the product runs is drawn, not listed.
   - Leave out anything you could not find in the code, and say so in that
     flow page's `meta.subtitle` (`content-rules.md`). Never fill a gap from
     memory or from what such products usually do. Parts left out on purpose
     go in the coverage file, not the subtitle.
7. **Render the product:**

   ```sh
   bash "${CLAUDE_PLUGIN_ROOT}/scripts/render.sh" flowchart/<name>.simple.workflow.json
   ```

   If it fails, read the message. Flowchart's own rule failures name the page,
   the node and the rule. Plain-language failures name the text to reword.
   Archify's source failures name the node, the file and the line count at
   the pinned commit: reread the file and cite the right line. Archify's
   layout failures end in `Fix:` with the change to make. Coverage failures
   list each part that is neither drawn nor listed: draw it, or list it with a
   reason. Change only what the message names and render again. Stop and
   report when the same failure survives two fixes, or after eight renders in
   all. If Archify is missing or too old, tell the user how to install it
   (the message says how) and stop.
8. **Report** in a few lines: the page to open (`flowchart/<name>.html`), the
   commit, the flows, the coverage line ("N of M parts drawn, K not drawn on
   purpose"), what you left out and why, and any dirty paths you skipped. Do
   not commit unless the user asks; remind the user to commit every file in
   `flowchart/` together.
