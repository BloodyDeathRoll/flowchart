# Coverage

Every part of the product is drawn, not only the main flow. A model traced from
code renders only when each part of the product is cited by a box or named as
not drawn, with a reason. The page says how much it draws, for example
"62 of 80 parts drawn, 18 not drawn on purpose."

## The parts

`scripts/inventory.mjs` lists the parts of the product at the model's pinned
commit, one entry per part with its file and line. No AI is involved:

```sh
node scripts/inventory.mjs <repo root> --rev=<commit>
```

| Kind | One entry per | A box draws it by citing |
|---|---|---|
| `cron` | crontab line, `vercel.json` cron, workflow schedule, systemd timer | its line |
| `ci` | GitHub Actions workflow | any line of the workflow |
| `route` | Next.js or Vercel route file | any line of the file |
| `route` | `app.get("/x")`, `@app.post("/x")` declaration | its line |
| `page` | Next.js page | any line of the file |
| `middleware` | Next.js middleware | any line of the file |
| `cli` | argparse subcommand, click or typer command, `[project.scripts]`, npm `bin` | its line |
| `npm-script` | `package.json` script, except dev-only ones (`dev`, `test`, `lint`…) | its line |
| `script` | file in a `scripts/` or `bin/` folder, executable file | any line of the file |
| `tool` | folder in `tools/` | any file in the folder |
| `service` | compose service, Procfile process | its line |
| `service` | Dockerfile, systemd service | any line of the file |
| `service` | Cloudflare Worker (`wrangler.toml`) | any file in its folder |
| `hook` | git hook file, pre-commit config | any line of the file |
| `hook` | Claude Code hook event in `hooks/hooks.json` | its line |
| `app` | Android activity, service, receiver, provider | its line |
| `app` | web app (`index.html` beside a Vite, webpack or Parcel config) | any file in its folder |
| `skill` | Claude Code skill, command or agent | any line of the file |
| `doc` | playbook or runbook | any line of the file |

- A citation with `end_line` covers the line-level parts inside its range,
  but only when the range spans 50 lines or fewer. One box citing a whole file
  does not draw every command in it.
- Test files, and anything under `vendor/`, `third_party/`, `node_modules/` or
  `examples/`, are not parts.
- The inventory fails when it finds no parts, or when the repo uses a stack it
  has no rules for (Go, Rust, Ruby, Java, PHP, Elixir, .NET, Swift, Dart). Add
  rules to `RULES` in `scripts/inventory.mjs` before drawing that product.

## Not drawn, on purpose

`flowchart/<name>.coverage.json` sits beside the model:

```json
{
  "notDrawn": [
    { "id": "script:scripts/backfill-posters.mts", "reason": "One-off data fix, run once in 2026-09." }
  ]
}
```

- `id` is the part's id as `scripts/inventory.mjs` prints it, for example
  `cli:run pipeline/src/rosa_pipeline/cli.py`. Ids hold no line numbers, so a
  part that moves keeps its id. A second cron with the same schedule in the
  same file gets ` #2` at the end of its id, and so on, in file order.
- Every entry needs a reason a reader can check.
- The check fails on an entry whose part no longer exists, on a part that is
  listed but also drawn, and on a part listed twice.

## The check

`scripts/render.sh` runs it before rendering, and CI runs it on every example:

```sh
node scripts/coverage.mjs flowchart/<name>.workflow.json
```

It prints each part that is neither drawn nor listed, and fails. Draw the
part in a box, citing its file and line, or add it to the coverage file with a
reason. A model drawn from a plan has no code yet, so it is not checked.

Pass every model of the product when it has more than one. `render.sh` passes
only the model it renders, so for now one model draws the whole product.
