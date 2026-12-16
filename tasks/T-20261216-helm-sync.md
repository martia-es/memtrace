---
id: T-20261216-helm-sync
status: done
phase: Adopción (primera impresión del repo)
review: human
files:
  - deploy/helm/memtrace/migrations/postgres/058_run_kind.sql
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 72f39a439f84
sessions: 019a98bc-3cdb-4d27-905b-c6356aad09b8
accepted_by: Marta
accepted_on: 2026-12-16
---
# Fix the failing Helm chart check (migration 058 not synced into the chart)

## Request
"Lo de helm sii abre tarea" (the `Helm chart` workflow fails on main, so it has no badge in the README).

## Clarifications
- Q: Open a task to fix the Helm parity failure | A: yes ("Lo de helm sii abre tarea") | by: Marta
- Q: Add a guard so it cannot be forgotten again | A: not asked; left out of scope and listed as a follow-up | by: Marta (scope kept to the fix)

## Target shape
Cause: `migrations/postgres/058_run_kind.sql` (added with the run-kind task) is listed in `kustomization.yaml` but was never copied into the chart, so `scripts/check-helm-parity.py` finds a ConfigMap that differs (the failing run is 49533924059, on commit 4597341).

Fix: run `scripts/sync-helm-chart.sh`, which copies `migrations/`, `k8s/config/` and `k8s/monitoring/config/` into the chart. Expected result: one new file, `deploy/helm/memtrace/migrations/postgres/058_run_kind.sql`, identical to the original. Nothing else changes.

## Decisions
- Use the repo's own sync script instead of copying the file by hand, so any other drift also shows up in the diff.
- Re-adding the README badge for the Helm chart is a separate follow-up once the run is green.

## Acceptance criteria
- [x] `scripts/sync-helm-chart.sh` produces only the new `058_run_kind.sql` in the chart (check with `git status`) | evidence: git status showed only that file (plus the task file); `cmp` says it is identical to migrations/postgres/058_run_kind.sql
- [x] The `Helm chart` workflow run on the branch is green | evidence: the workflow has no trigger on plain branches, so it ran on main after the merge (Marta: "fusionalo"): run 49817621457, success

## Assumptions
- [x] The only drift is migration 058; if the script changes other files, I stop and ask before including them | confirmed: Marta 2026-12-16
- [x] `helm` is not installed locally, so the parity check is proven by the CI run on the pushed branch | confirmed: Marta 2026-12-16

## Next step
Built and merged to main at Marta's request. Person runs `/confirm` and `/accept`.

## History
