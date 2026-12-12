---
id: T-20261212-mem-spike-conclusions
status: done
phase: Phase 2 (Mem), documentation
files:
  - docs/adrs/evaluation/adr-105-mem-cause-taxonomy-and-llm-classification.md
  - docs/adrs/README.md
  - docs/research/mem-graph-spike.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 74144006dbb0
sessions: b120673b-69ed-4dc9-9cf9-5c99544eebe8
accepted_by: Marta
accepted_on: 2026-12-12
---
# Keep the conclusions of the two Mem spikes and drop their branches

## Request
"y son entonces ramas que se pueden descartar?" Proposal accepted in the chat ("ok"): save the conclusions in `main` and
delete `feat/mem-datasets` and `feat/spike-mem-graph`, locally and on GitHub.

## Clarifications
- Q: Do we save the conclusions in main (the cause-taxonomy decision, renumbered, and a short note about the graph) and delete `feat/mem-datasets` and `feat/spike-mem-graph`, locally and on GitHub? | A: ok | by: Marta

## Target shape
```
docs/adrs/evaluation/adr-105-mem-cause-taxonomy-and-llm-classification.md   the ADR-104 of the branch, renumbered
docs/adrs/README.md                                                         one new row (105)
docs/research/mem-graph-spike.md                                            question, what was built, what was seen
docs/backlog.md                                                             one line in the change log
```
After merging: both branches and the `mem-datasets` and `spike-mem-graph` worktrees are gone. No spike code is kept.

## Decisions
- Only documents are rescued; the code of both spikes is discarded (clarification 1).

## Acceptance criteria
- [x] ADR-105 and the graph note are in `docs/`, without links to files that only existed in the branches | evidence: both files written; no `bench_data` or `spikes/mem-graph` paths in them
- [x] `python3 scripts/check-md-links.py` passes | evidence: run in this worktree, OK
- [ ] The two branches and their worktrees no longer exist, locally or on GitHub (after merging)

## Assumptions
- [x] The ADR is marked as accepted but deferred: not being pursued now, to be resumed if lessons prove useful and failures go undetected | confirmed: Marta 2026-12-12
- [x] The uncommitted changes in the `spike-mem-graph` worktree (two options to choose the input and output file) are lost | confirmed: Marta 2026-12-12
- [x] `docs-site/` is not touched: nothing changes for users | confirmed: Marta 2026-12-12

## Next step
Person validates, `/confirm`, `/accept`; then merge, push main and delete the two branches and worktrees (third criterion). Ignored local data in those worktrees (mem-datasets: 413 MB in spikes/mem/data) goes with them.

## History
