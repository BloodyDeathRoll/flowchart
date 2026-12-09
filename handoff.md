# Session Handoff — 2026-12-09

## Goal
Build and ship the Flowchart Claude Code plugin (repo BloodyDeathRoll/flowchart): it draws a human-readable flowchart of a whole product from its code (or plan), keeps it current after each commit, and publishes it. Then turn it on for rosa and WTW and publish their charts.

## Current State
- Plugin: all 23 board items Done (project https://github.com/users/BloodyDeathRoll/projects/7), phases 0-5 merged, CI green on main (`352f859`). Release v0.2.0 published (`003a507`). The user's installed copy is 0.2.0 (user scope, **disabled** at user scope — on per project).
- A product = `flowchart/<name>.simple.workflow.json` overview (one box per flow; first box in `nodes` = main flow) + `<name>.simple.<flow>` and `<name>.advanced.<flow>` pages + `<name>.coverage.json`. `scripts/render.sh` renders all pages and writes `<name>.html`: Simple tab (overview, click to drill) and Advanced tab (one flow at a time, button per flow). Width shared across tabs by postMessage; works from disk and http.
- Coverage check (`scripts/inventory.mjs` + `scripts/coverage.mjs`): every part (cron, route, script, tool, page, hook, playbook) drawn or listed with a reason, else render fails.
- Stop hook (`scripts/stop-hook.mjs`) asks for `/flowchart:update` when commits change drawn files or add an undrawn part.
- rosa: flowchart on, committed and pushed; live at https://bloodydeathroll.github.io/rosa/ (workflow `.github/workflows/flowchart-pages.yml`, publishes only `flowchart/`, copies `rosa.html` to `index.html`). New `README.md` links to it. 77 of 80 parts drawn at the last update. Local `~/Projects/rosa` main was 8 behind origin at last check (others' commits).
- WTW: same setup via PRs #484 and #485, live at https://bloodydeathroll.github.io/wtw/, README links to it, 100 of 131 parts drawn. `~/Projects/wtw` main synced with origin (`9e5c5d4`).
- Untested: Mac/Windows install; any project besides rosa, WTW, this repo, tidy plan.

## Active Files
- `scripts/inventory.mjs`, `coverage.mjs` — part list and coverage check (P5-1, P5-2).
- `scripts/product.mjs` — page naming, product checks, `advancedFlows`, tabs page; `scripts/tabs.html`, `scripts/frame-width.html` — tabs page and shared-width script.
- `scripts/render.sh` — check, coverage, render every page, write `<name>.html`; deletes a stale `<name>.advanced.html`.
- `scripts/stop-hook.mjs` — update hook incl. `newParts()` (P5-7).
- `skills/adopt|init|update/SKILL.md` — draw/update every flow.
- `references/model.md`, `content-rules.md`, `coverage.md`, `update.md` — rules.
- `README.md` — install once, on/off per project incl. committing `.claude/settings.json`.
- rosa: `.gitignore`, `.claude/settings.json`, `flowchart/`, `README.md`, `.github/workflows/flowchart-pages.yml`.
- wtw: same plus `.gitattributes`, a `docs/INTEGRATION.md` entry.

## Changes Made This Session
1. Phases 0-4 (plugin skeleton, model, render, init/adopt, update hook, docs, v0.1.0) — see git log.
2. User rejected the first rosa chart as unreadable for humans; prototypes led to plain-language Simple and Advanced tabs.
3. Phase 5 (#45-#51): inventory, coverage, whole-product pages, plain-language check, tabs, adopt/init draw every flow, hook flags new parts. Acceptance on rosa and WTW passed.
4. #52: Advanced tab showed the same overview as Simple; replaced with one flow at a time + flow buttons; Advanced pages lost `meta.parentHref`. Main flow = first overview box (Archify `mainPath` needs edges left to right, unusable).
5. #53 v0.2.0. #54 README: the per-project switch must be committed or worktrees (Paradev workspaces) don't get it.
6. rosa/WTW: turned on, re-drawn on current code, pushed, GitHub Pages + README links.

## Failed Attempts
- Archify flat workflow from `adopt` as the only view: unreadable for humans (code names, one model box). Fixed by plain-language rules and tabs.
- Matching tab widths by editing diagrams: broke Simple's simplicity; reverted. Reading the other frame's DOM fails from disk (Chrome blocks file:// cross-frame); postMessage works.
- Advanced width: Archify fits a page only while visible, a hidden page reports full width; tabs keep the last width seen while visible.
- Overview `mainPath` to mark the main flow: Archify rejects <2 items and requires matching left-to-right edges.
- Installing at `~/Projects` folder scope: settings don't cascade to subfolders.
- Enabling at user scope to reach workspaces: wrong, the user wants on/off per project; reverted. Real cause: rosa's `.gitignore` ignored `.claude/`, and uncommitted project settings don't reach git worktrees.
- rosa was drawn from a stale local main (122 behind) — always fetch and check `git status -sb` before adopt/update.
- `claude plugin update` testing with a copied HOME still updated the real install.
- rosa pre-push hook fails without `~/.local/bin` on PATH (uv); export PATH before pushing.
- Pages site root returned 404 without `index.html`; the workflow now copies `<name>.html` to `index.html`. First deploy of that hit a transient GitHub artifact error; re-run worked.

## Next Step
1. No blocking work; optional follow-ups are in item 2. If the user turns on another project: README "Turn it on in a project" steps, `/flowchart:adopt`, then (ask first) copy rosa's `.github/workflows/flowchart-pages.yml` with the name changed, enable Pages (`gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow`), add a README link.
2. Follow-ups noted, not done: the plugin doesn't create the Pages workflow or README link itself; `README.md` says "Tested on Linux only"; rosa workspace `tachyon-ig-redirect` (2 own commits, far behind main) still has Flowchart off.
3. History, not permission: on 2026-12-08 the user approved publishing rosa and WTW charts publicly and pushing to rosa main; re-ask before publishing anything new.
