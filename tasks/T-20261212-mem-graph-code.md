---
id: T-20261212-mem-graph-code
status: done
phase: Phase 2 (Mem), spikes
files:
  - spikes/mem-graph/
  - docs/research/mem-graph-spike.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 2955efa41ea3
sessions: b120673b-69ed-4dc9-9cf9-5c99544eebe8
accepted_by: Marta
accepted_on: 2026-12-12
---
# Keep the code of the graph spike, including the lesson replay

## Request
"si" to: push `main`, keep `replay.py` and `replay_app.py`, then delete `feat/spike-mem-graph`.

## Clarifications
- Q: Do we push main, keep `replay.py` and `replay_app.py` in main and then delete `feat/spike-mem-graph`? | A: si | by: Marta

## Target shape
`spikes/mem-graph/` in `main` with the code of the branch plus what was never committed (`replay.py`, `replay_app.py`, the
input/output options of `build_graph.py` and `export_traces.py`). No `__pycache__`, `data/` or `out/`.
The graph note says the code is there. Then the branch and its worktree are deleted.

## Decisions
- The whole spike is kept, not only the two files: `replay.py` imports `build_graph` and `judge` and runs `export_traces.py`
  with the uncommitted `--out` option, so alone it would not run. This changes the earlier "no spike code is kept".

## Acceptance criteria
- [x] The scripts in `spikes/mem-graph/` compile | evidence: all `spikes/mem-graph/*.py` parse
- [x] No `__pycache__`, data or keys are committed | evidence: only code, README, lockfile and .gitignore copied; key search found nothing
- [x] `python3 scripts/check-md-links.py` passes | evidence: OK, run in this worktree
- [ ] `feat/spike-mem-graph` and its worktree no longer exist, locally or on GitHub (after merging)

## Assumptions
- [x] The local data and results of the spike (`data/`, `out/`) are deleted with the worktree | confirmed: Marta 2026-12-12
- [x] The replay is kept as it is, without running it | confirmed: Marta 2026-12-12

## Next step
Person validates, `/confirm`, `/accept`; then merge, push main and delete `feat/spike-mem-graph` and its worktree.

## History
