# Keeping the model current

The model is pinned to one commit (`meta.repository.revision`). When the code
moves on, the model is brought to the new `HEAD` box by box. It is never
redrawn from scratch.

## When

The plugin's Stop hook (`scripts/stop-hook.mjs`) runs at the end of every
Claude turn in a repo with a `flowchart/` folder. It sees commits made
anywhere: in Claude, in a terminal, or pulled. When the commits since a
model's pin changed a file the model draws, it asks Claude to run
`/flowchart:update` before finishing. It also asks when the commits added a
part of the product (`scripts/inventory.mjs`) that no box draws and the
coverage file (`coverage.md`) does not list, and names the part. A part whose
lines only moved is not new: parts are named, not numbered by line. It asks
once per `HEAD`, so declining does not loop. Commits that touch no drawn file
and add no part leave the model as it is: the next update still sees them,
because it diffs from the pin.

After a rebase or a force-push the pin may no longer be in the branch's
history: the model is then `diverged` and updates from the old pin, or
`missing` (the hook stays quiet) once git has dropped that commit.

Only committed code counts: uncommitted edits are not traced. Set
`FLOWCHART_HOOK=off` to switch the hook off, or run `/flowchart:update` by
hand at any time.

## What changed

```sh
node scripts/changes.mjs flowchart/<name>.workflow.json [--apply]
```

It diffs the pinned commit against `HEAD` and prints JSON:

| `status` | Meaning |
|---|---|
| `plan` | the model is from a plan (no `meta.repository`) |
| `current` | the model is pinned to `HEAD` |
| `behind` | there are commits since the pinned one |
| `diverged` | the pinned commit is on another branch; update as for `behind` |
| `ahead` | the checkout is older than the pinned commit; leave the model alone |
| `missing` | the pinned commit is not in this repo (fetch it, or adopt again) |

For `behind` and `diverged`, `nodes` lists every box with a cited source in a changed file,
with one state per source. `citedChanged` lists every cited file that
changed, even where no cited line did. `other` lists up to 50 changed files
that no box cites; `otherTotal` counts them all and `otherDirs` counts them by folder.

| Source state | Meaning | Who fixes it |
|---|---|---|
| `same` | the cited line is unchanged | nothing to do |
| `moved` | the cited line is unchanged but its number shifted | `--apply` |
| `renamed` | the cited file was renamed (`newPath`) and the cited line is unchanged; for a whole-file citation, the file is unchanged too | `--apply` |
| `changed` | the cited line itself was edited or removed | the update skill |
| `gone` | the cited file was deleted, and git found no rename | the update skill |
| `file-changed` | the source cites a whole file and that file changed | the update skill |

A `changed` or `gone` source carries `was`: the cited line's text at the
pinned commit. A source in a renamed file carries `newPath`, also when it is
`changed` or `file-changed`.

`--apply` writes the shifted line numbers and renamed paths, pins the model
to `HEAD`, and adds
`review`: the boxes that still need a person or the update skill. It leaves
`changed` and `gone` sources as they were, so their old line stays visible
until the box is reviewed.

## Reviewing a box

Read the cited file at `HEAD`. Then, for the box:

- **Same job, new lines:** cite the lines that show it now, in `newPath` if
  the file was renamed.
- **Same job, new mechanism or number:** update `sublabel`, `tag` or
  `explanation` and cite the new lines.
- **Gone from the code:** remove the box and its edges, or re-cite it where
  the code moved.

Then read the diff of every file in `citedChanged`
(`git diff <from> <to> -- <file>`): a new step, gate or failure state, or a
changed behaviour of a drawn box, can land on lines no box cites yet. Last,
look at `other` and `otherDirs` for files in the drawn flow. Anything that
adds a stage, a gate or a failure state gets a new box, wired in with edges;
anything that changes a box's job updates that box. Files outside the flow
change nothing.

## From a plan to code

A product started with `init` has a model from a plan. When its first code
lands:

1. Add `meta.repository`, pinned to `HEAD`.
2. Every box that is now built gets `sources` and the runtime that really
   runs it in `tag`.
3. Every box that is not built yet keeps no `sources`, and its `tag` starts
   with `planned · ` (for example `planned · python · score.py`, or
   `planned · human` for a gate).
4. Update `meta.subtitle`: traced from code at the commit, with planned boxes
   from the plan file.

On later updates, a planned box whose code has landed loses the `planned · `
prefix and gains its `sources`.
