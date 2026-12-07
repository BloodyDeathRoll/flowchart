# Trial: `adopt` on rosa (P2-3)

`/flowchart:adopt the forecast publish cycle`, run headless on a fresh clone
of rosa at `8a68077`, compared with the hand-drawn model in
`examples/rosa/rosa.workflow.json` (traced at `afe8b59`). Run on 2026-12-07.

## Setup

- **First run, discarded:** the agent read `examples/rosa/rosa.workflow.json`
  from the plugin folder and reproduced it. The `adopt` skill now says not to
  read existing models.
- **Second run:** the plugin folder without `examples/`. The transcript shows
  it read only rosa and Archify's own schema and examples. It took 18 turns
  and passed `check-model.mjs` and Archify's source check on the first render.

## Result

The hand model has 22 nodes, the `adopt` model 19. Both follow the same
two-row loop with `skill.json` as the return edge.

| | Hand (P0-2) | `adopt` |
|---|---|---|
| Stations | 15 | 12 (fetch, quota guard and ECMWF folded into one box) |
| Gates | 1, commit to main | 1, push to main |
| Failure states | 6 | 6 |
| Schedule cited from | `deploy/oracle/README.md` | `deploy/oracle/setup.sh`, the crontab line itself |

**Found by `adopt`, missed by hand** (each checked against rosa at `8a68077`,
and each already at the same lines at `afe8b59`, so these are misses in the
hand model, not later changes):

- An overlapping cron start exits 0 with no alert, because the `flock` skip
  comes before the `ERR` trap (`publish.sh:26`, `:44`).
- `archive --stations skip` failing alerts and the cycle continues
  (`publish.sh:162-163`).
- `run --all` exits 4 only when at most 5% of spots fail; above that it
  exits 1 and nothing deploys (`cli.py:214`).

**Drawn by hand, left out by `adopt`** (its subtitle says so): the freshness
watchdog on `rosa-backup` (another machine) and the Open-Meteo fallback alert.

**Drawn by `adopt`, left out by hand on purpose:** `run_evidence`, the
evidence steps after the deploy, as one station.

## Verdict

On this flow, in this one run, `adopt` matches or beats the hand-drawn model.
The one failure was reading a ready-made model; the skill now forbids it.
The run transcripts are not kept in this repo.
