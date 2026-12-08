# Working on the plugin

From the root of your clone, run Claude Code with the plugin loaded:

```sh
claude --plugin-dir .
```

Checks (the same ones CI runs):

```sh
claude plugin validate .
node --test scripts/*.test.mjs
scripts/check-examples.sh <path to archify skill> out   # pages go to out/
```

`check-examples.sh` renders every model in `examples/` and checks each cited
line against its pinned commit. It needs git and an Archify 3.3.5 checkout.

List every part of a product (crons, routes, pages, CLI commands, scripts,
tools, services, hooks, apps, skills and playbook docs), one per line with its
file and line:

```sh
node scripts/inventory.mjs <repo root> [--rev=<commit>] [--json]
```

It reads tracked files only and fails when it finds no parts, or when the repo
uses a stack it has no rules for (Go, Rust, Ruby and others). Add rules to
`RULES` in `scripts/inventory.mjs`.

Check that a model draws every part, or lists it as not drawn
(`references/coverage.md`); `render.sh` runs this before rendering:

```sh
node scripts/coverage.mjs flowchart/<name>.workflow.json
```
