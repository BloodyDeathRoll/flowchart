# The model file

One product, one model: a single file, or the set of pages under "Pages". The
model is the source of the flowchart; the HTML pages are rendered from it and
can be rebuilt at any time.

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

## Pages: the whole product

A product is drawn in full: every flow, not only the main one. Each flow gets
two pages, one for each view, and an overview links them.

```text
flowchart/<name>.simple.workflow.json            overview: one box per flow
flowchart/<name>.simple.<flow>.workflow.json     a flow, written for people (Simple)
flowchart/<name>.advanced.<flow>.workflow.json   the same flow, every step and failure (Advanced)
flowchart/<name>.coverage.json                   parts not drawn, with reasons
```

- `<flow>` is the flow's short name in lower-case letters, digits and
  hyphens, for example `seed-spots`.
- Every box of the overview is a flow: its `drilldowns` link to
  `<name>.simple.<flow>.html`. The flow needs both pages.
- A Simple page sets `meta.parentHref` to `<name>.simple.html`, so its Back
  button returns to the overview. An Advanced page has no `meta.parentHref`:
  it opens from the Advanced tab's flow buttons, not from an overview.
- The overview lists the main flow's box first in `nodes`; the Advanced tab
  opens on that flow. The order in `nodes` does not change the layout.
- `<name>.html` is the page to open: the Simple and Advanced views as two
  tabs, Simple first, at one shared width. Simple shows the overview; Advanced
  shows one flow's Advanced page, with one button per flow to switch.
  `render.sh` writes it, and adds a small script to every page that shares
  the width by message, so it works opened from disk as well as from a
  server. Commit every page with the models.
- All pages are pinned to the same commit, and coverage counts the boxes of
  every page together.
- Simple pages are written for people; the content rules for detailed views
  (`content-rules.md`) apply to Advanced pages only.
- A single `<name>.workflow.json` still renders as one page, as before.

## Format

The model is an [Archify](https://github.com/tt-a1i/archify) workflow, schema
version 2 (`archify/schemas/workflow.schema.json` in Archify 3.3.5). Flowchart
adds no fields of its own. On top of Archify's schema, it requires:

| Field | Rule |
|---|---|
| file name | `<name>.workflow.json`, or a page name from "Pages"; `<name>` is lower-case letters, digits and hyphens |
| whole file | one JSON object |
| `schema_version` | `2` |
| `diagram_type` | `"workflow"` |
| `meta.output` | the file name with `.html` for `.workflow.json`, for example `"rosa.simple.html"` |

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

A whole product renders from its overview:

```sh
scripts/render.sh flowchart/<name>.simple.workflow.json
```

It checks every page and the links between them, checks coverage across all
pages, then renders the overview and both pages of every flow into
`flowchart/`, and writes `<name>.html`.

Either way, it runs the check above, then renders with Archify at
`standard` quality and runs Archify's artifact check on the page. A model
traced from code is checked against the git repo it sits in, so commit the
code you cite first. It needs Archify 3.3.5 or later, found in `$ARCHIFY_DIR`,
`.claude/skills/archify` (relative to where you run it) or
`~/.claude/skills/archify`.
