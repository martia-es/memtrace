---
id: T-20261211-alerts-rebase
status: done
phase: alerts (ADR-086)
review: human
files:
  - migrations/postgres/
  - kustomization.yaml
  - deploy/helm/
  - docs/backlog.md
  - dashboard/node_modules
  - tasks/T-20261211-alerts-rebase.md
approved_by: Marta
approved_on: 2026-12-11
fingerprint: 8023b8c6c5e7
sessions: 76def606-93b9-4b32-ac02-978efeed1c50
accepted_by: Marta
accepted_on: 2026-12-11
---
# Rebase feat/alerts-security-quality on main so it can be merged

## Request
"hazlo": bring the branch `feat/alerts-security-quality` (security and evaluation-quality alert rules, 3 commits from 2026-10-25) up to date with `main` and leave it ready to validate. Do not merge to main until the person validates.

## Decisions
- Migration `052_alert_security_and_evaluation.sql` collides with `052_dataset_category.sql` already in main (main also has 053 and 054): renumber it to `055_alert_security_and_evaluation.sql` and update every reference (`kustomization.yaml`, Helm, docs).
- The branch tracks `dashboard/node_modules` (a symlink to a local folder by mistake): remove it from the branch.
- Conflicts in `docs/backlog.md` and `kustomization.yaml` are resolved keeping both sides' content.
- Rebase rewrites the branch history: it is pushed with `--force-with-lease`, only to this branch.

## Acceptance criteria
- [x] The branch has no conflicts with main and the migration is numbered 055 | evidence: `git rebase main` finished; `migrations/postgres/055_alert_security_and_evaluation.sql` listed in `kustomization.yaml`
- [x] `dashboard/node_modules` is not tracked | evidence: `git ls-files dashboard/node_modules` returns nothing after commit "stop tracking the node_modules symlink"
- [x] `npm run typecheck` and `npm test` pass in `api/` and `dashboard/` | evidence: api 1373 passed / 252 skipped; dashboard 1055 passed; both typechecks clean
- [x] `python3 scripts/check-helm-parity.py` and `python3 scripts/check-md-links.py` pass | evidence: check-md-links OK (139 files); parity: `kubectl kustomize .` builds, but `helm` is not installed here so the Helm side was NOT run (PARTIAL, person to run it)

## Next step
Person validates: run `python3 scripts/check-helm-parity.py` where `helm` exists, follow the test plan, then merge to main.

## History
- 2026-12-11: defined.
