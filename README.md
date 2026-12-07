# Flowchart

A Claude Code plugin that keeps a living flowchart of a product: every element
and how it runs. Start it with a new product or point it at an existing one;
it then updates the flowchart with every code change.

**Status:** early. Nothing usable yet. The plan and work packages are in
[`docs/PLAN.md`](docs/PLAN.md); progress is on the
[project board](https://github.com/users/BloodyDeathRoll/projects/7).

## Requirements

- [Claude Code](https://claude.com/claude-code)
- [Archify](https://github.com/tt-a1i/archify) 3.3.5 or later, installed as a
  Claude Code skill in `~/.claude/skills/archify` or `.claude/skills/archify`.
  Flowchart renders through it and does not bundle a copy.
- Node.js 18 or later (for Archify's renderer)

## Use

| Skill | When |
|---|---|
| `/flowchart:init` | a new product with a plan and little or no code |
| `/flowchart:adopt` | an existing product: learns the code and draws its first flowchart |
| `/flowchart:update` | after commits: changes only the boxes the commits touched |

Once a product has a model, a Stop hook checks at the end of each Claude
turn. When commits since the last update changed a file the flowchart draws,
it asks Claude to run `/flowchart:update`, once per commit.
Set `FLOWCHART_HOOK=off` to switch it off.

## The model

Each product has one model, `flowchart/<name>.workflow.json`, in its own
repo. See [`references/model.md`](references/model.md). Render it to a page
with:

```sh
scripts/render.sh flowchart/<name>.workflow.json
```

## Development

CI validates the plugin manifest and renders every model in `examples/`
with Archify, checking each cited source line against its pinned commit.
Run the same check locally (needs Node.js, git, and an Archify v3.3.5 checkout, as in CI):

```sh
scripts/check-examples.sh <path to archify skill> out
```

## License

MIT. Archify is a separate project under Apache-2.0.
