# Flowchart

A Claude Code plugin that keeps a living flowchart of a product: every element
and how it runs. Start it with a new product's plan or point it at an existing
codebase. From then on it updates the flowchart as the code changes.

Each flowchart is a model file in the product's own repo, so every change to
it is a git diff reviewed with the code. Every box cites the file and line it
comes from, and [Archify](https://github.com/tt-a1i/archify) checks each
citation against the pinned commit when it renders the page.

**Status:** version 0.1. The plan and work packages are in
[`docs/PLAN.md`](docs/PLAN.md); progress is on the
[project board](https://github.com/users/BloodyDeathRoll/projects/7).

## Install

1. **Node.js 18 or later and git.**
2. **Archify 3.3.5 or later** (tested with 3.3.5), as a Claude Code skill.
   Archify's own installer puts it in `~/.claude/skills/archify`, where
   Flowchart looks for it:

   ```sh
   npx -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
   ```

   Flowchart also looks in `.claude/skills/archify` and in `$ARCHIFY_DIR`.
3. **The plugin**, from this repo's marketplace (Claude Code 2.1.275 or later):

   ```text
   /plugin install flowchart --marketplace BloodyDeathRoll/flowchart
   ```

   Or from a shell: `claude plugin install flowchart --marketplace BloodyDeathRoll/flowchart`.
   To work on the plugin itself, clone this repo and run
   `claude --plugin-dir ./flowchart`.

## Use

| Skill | When |
|---|---|
| `/flowchart:init` | a new product with a plan and little or no code |
| `/flowchart:adopt` | an existing product: learns the code and draws its first flowchart |
| `/flowchart:update` | after commits: changes only the boxes the commits touched |

### A new product

Run `/flowchart:init` in the product's repo. It reads the plan (for example
`docs/PLAN.md`), writes `flowchart/<name>.workflow.json` and renders
`flowchart/<name>.html`. Nothing is built yet, so no box cites code.

When the first code lands, `/flowchart:update` turns the plan model into a
model traced from code. Built boxes cite their files and lines. Boxes not built
yet stay, with a runtime pill starting `planned · `, until their code lands.

### An existing product

Run `/flowchart:adopt` in the repo, optionally naming the flow
(`/flowchart:adopt the publish cycle`). It freezes the current commit, reads
the code, and writes and renders the model with every box cited.

### Staying current

Once a repo has a `flowchart/` folder, a Stop hook checks at the end of each
Claude turn. When commits since the last update changed a file the flowchart
draws, it asks Claude to run `/flowchart:update`, once per commit. The update
moves line numbers that only shifted without an LLM, reviews only the boxes
whose code changed, follows renamed files, and adds boxes for new steps.
Commits made outside Claude are picked up at the next turn. Set
`FLOWCHART_HOOK=off` to switch the hook off.

## Examples

| Example | Shows |
|---|---|
| [`examples/rosa`](examples/rosa/rosa.workflow.json) | a model traced from code: rosa's forecast publish cycle, with gates, failure lanes and a return path |
| [`examples/tidy`](examples/tidy/tidy.workflow.json) | a model from a plan ([`PLAN.md`](examples/tidy/PLAN.md)), before any code exists |

CI renders both on every pull request; the pages are in the run's
`example-flowcharts` artifact.

## How it works

- [`references/model.md`](references/model.md): where the model lives, its
  format, and how to render it.
- [`references/content-rules.md`](references/content-rules.md): what goes in
  each box, gate, failure, arrow and card.
- [`references/update.md`](references/update.md): how updates map commits onto
  boxes, and when the hook asks.

To render by hand:

```sh
scripts/render.sh flowchart/<name>.workflow.json
```

## Development

CI validates the plugin manifest, runs the script tests and renders every
model in `examples/` with Archify, checking each cited line against its pinned
commit. To run the same checks locally (Node.js, git and an Archify v3.3.5
checkout):

```sh
node --test scripts/*.test.mjs
scripts/check-examples.sh <path to archify skill> out
```

## License

MIT. Archify is a separate project under Apache-2.0.
