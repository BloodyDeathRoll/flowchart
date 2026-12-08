# The model file

One product, one model. The model is the source of the flowchart; the HTML page
is rendered from it and can be rebuilt at any time.

## Location and name

```text
<product repo>/flowchart/<name>.workflow.json   the model (committed)
<product repo>/flowchart/<name>.html            the rendered page (committed)
```

- `<name>` is the product's short name in lower-case letters, digits and
  hyphens, for example `rosa`.
- A repo with more than one product keeps one model per product in the same
  `flowchart/` folder.
- `<name>.coverage.json` beside the model names the parts of the product
  that are not drawn, each with a reason (`coverage.md`). Commit it with the
  model.
- Every change to the flowchart is a change to the model, so it shows up as a
  git diff and is reviewed with the code.
- The page is committed too, about 1 MB, so anyone can open the flowchart
  from the repo without Archify. Commit it together with the model it was
  rendered from.

## Format

The model is an [Archify](https://github.com/tt-a1i/archify) workflow, schema
version 2 (`archify/schemas/workflow.schema.json` in Archify 3.3.5). Flowchart
adds no fields of its own. On top of Archify's schema, it requires:

| Field | Rule |
|---|---|
| file name | `<name>.workflow.json`; `<name>` is lower-case letters, digits and hyphens |
| whole file | one JSON object |
| `schema_version` | `2` |
| `diagram_type` | `"workflow"` |
| `meta.output` | `"<name>.html"`, the same `<name>` as the file |

## Plan or code

- **From a plan** (nothing built yet): no `meta.repository` and no `sources`.
  `meta.subtitle` says the names are the planned ones and where the plan lives.
- **From code:** `meta.repository` pins the product repo's credential-free
  `origin` URL and the full 40-character commit the model was traced from. Each
  node's `sources` cite the files and lines that show it. Archify checks every
  cited line against that commit, so only committed code can be cited.

`meta.repository` fields (Archify's `common.schema.json`):

| Field | Value |
|---|---|
| `url` | the origin URL without credentials, for example `https://github.com/org/repo` |
| `revision` | the full 40-character commit SHA |
| `provider` | `github`, `gitee` or `gitlab`, for links to the forge; omit for other hosts |
| `link_mode` | `web` (default) links each source to the forge; `local-only` for an SSH origin (`git@host:...` or `ssh://...`) or an unsupported host |

## Check

```sh
node scripts/check-model.mjs flowchart/<name>.workflow.json
```

It checks the rules in the table above and the rules marked **(checked)** in
[`content-rules.md`](content-rules.md). Archify's own validator checks the
schema, the layout and the cited sources when the model is rendered.

## Render

```sh
scripts/render.sh flowchart/<name>.workflow.json
```

Runs the check above, then renders `flowchart/<name>.html` with Archify at
`standard` quality and runs Archify's artifact check on the page. A model
traced from code is checked against the git repo it sits in, so commit the
code you cite first. It needs Archify 3.3.5 or later, found in `$ARCHIFY_DIR`,
`.claude/skills/archify` (relative to where you run it) or
`~/.claude/skills/archify`.
