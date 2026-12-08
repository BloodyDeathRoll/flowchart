---
name: adopt
description: Learn an existing codebase and draw its first living flowchart, with every box traced to a file and line. Use when the user wants a flowchart of a product that already has code, asks to "adopt", "map this codebase", "flowchart this repo", or to start following an existing product.
---

# Adopt an existing product

Read the code, find how the product actually runs, and write its first model,
`flowchart/<name>.workflow.json`, traced to the current commit. Then render it
to `flowchart/<name>.html`. Later code changes update this same model.

## Before you start

Read these two files in full. They are the contract for every model:

- `${CLAUDE_PLUGIN_ROOT}/references/model.md`
- `${CLAUDE_PLUGIN_ROOT}/references/content-rules.md`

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
2. **Pick `<name>` and the flow.** `<name>` is the product's short name in
   lower-case letters, digits and hyphens, from its README or manifest. The
   flow is the one the user named; otherwise the product's main runtime
   loop (what runs on a schedule, on a request, or as the agent loop). If
   the product has several flows of equal weight, ask which one to draw. If
   `flowchart/<name>.workflow.json` already exists, stop and ask the user:
   this skill starts a model, it does not replace one.
3. **Discover. Don't assume.** Draw from the code only: do not read the
   plugin's example models (`${CLAUDE_PLUGIN_ROOT}/examples/`) or any other
   flowchart of this product. For a large repo, hand the search to an
   Explore agent and read the orchestrator yourself.

   | Question | Where to look |
   |---|---|
   | What is this? | `README*`, `CLAUDE.md`, `docs/PLAN.md`, the manifest |
   | What starts it? | cron, timers, CI, `bin/`, entry points, `Procfile`, compose files |
   | What is enabled? | the config or registry the docs point to; read it, never trust prose about it |
   | What are the stages? | the runner or orchestrator, in call order |
   | What comes in and goes out? | API clients, fetchers, writers, renderers, deploy targets |
   | Who decides? | approvals, review pages, flags, manual steps: these become gates |
   | What fails, and where does it land? | exit codes, traps, retry, handoff, rejected states: these become failure nodes |
   | What runs each stage? | the invocation: `claude -p`, a script, a cron line: the runtime pill |

4. **Write the model** at `flowchart/<name>.workflow.json`, creating the
   `flowchart/` folder if needed:
   - `meta.repository`: `url` = the clean origin URL, `revision` = the full
     `HEAD` SHA, `provider` when the host is GitHub, Gitee or GitLab.
   - Every node has `sources`: the file and line that show it, up to three.
     Paths are relative to the repo root. Open the file and read the line
     before you cite it.
   - `meta.subtitle` names the files the flow was traced from and anything
     left out on purpose.
   - Leave out anything you could not find in the code. Never fill a gap
     from memory or from what such products usually do.
5. **Render:**

   ```sh
   bash "${CLAUDE_PLUGIN_ROOT}/scripts/render.sh" flowchart/<name>.workflow.json
   ```

   If it fails, read the message. Flowchart's own rule failures name the node
   and the rule. Archify's source failures name the node, the file and the
   line count at the pinned commit: reread the file and cite the right line.
   Archify's layout failures end in `Fix:` with the change to make.
   Coverage failures list each part of the product that is neither drawn nor
   in `flowchart/<name>.coverage.json`: draw it, citing its file and line,
   or list it there with a reason (`${CLAUDE_PLUGIN_ROOT}/references/coverage.md`). Change
   only what the message names and render again. Stop and report when the
   same failure survives two fixes, or after five renders in all.
   If Archify is missing or too old, tell the user how to install it
   (the message says how) and stop.
6. **Report** in a few lines: the model and page paths, the commit, the
   number of stations, gates and failures, the coverage line ("N of M parts
   drawn"), what you left out and why, and
   any dirty paths you skipped. Do not commit unless the user asks; remind the user to
   commit the model and its page together.
