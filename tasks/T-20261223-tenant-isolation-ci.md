---
id: T-20261223-tenant-isolation-ci
status: done
phase: Phase 1.96 (security, ADR-087 P1)
review: human
files:
  - .github/workflows/tenant-isolation.yml
  - docs/security-pending.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 257904f7f24c
sessions: 7c6483e7-c34f-4c01-8e40-a64e93d3df63
accepted_by: Marta
accepted_on: 2026-12-23
---
# Run the tenant isolation test in CI

## Request
"Aislamiento entre clientes | El test que lo comprueba se lanza a mano; debe correr en CI <- hazlo"

## Clarifications
- Q: ¿Qué pruebas lanzamos en CI? | A: Solo aislamiento | by: Marta
- Q: ¿Cuándo debe ejecutarse? | A: Cambios de API/migraciones | by: Marta

## Target shape
New workflow `.github/workflows/tenant-isolation.yml`:

    on: workflow_dispatch, and pull_request / push to main touching
        api/**, migrations/clickhouse/** or the workflow itself
    steps:
      1. start a throwaway ClickHouse 24.3 container
      2. apply migrations/clickhouse/*.sql in order
      3. npm ci in api/
      4. CLICKHOUSE_INTEGRATION=1 npx vitest run tests/integration/tenant-isolation.test.ts

The job fails if any read returns another tenant's data.

## Decisions
- Only `tenant-isolation.test.ts` (Clarification 1); path-filtered triggers (Clarification 2).
- Remove the "Test de aislamiento en CI" row from `docs/security-pending.md`. No user-facing docs change.

## Acceptance criteria
- [x] The workflow steps pass locally against a throwaway ClickHouse, with the test run (not skipped) | evidence: podman, ClickHouse 24.3, all migrations applied, 13/13 tests passed
- [x] The workflow passes on GitHub Actions | evidence: PR 89, check "No read crosses tenants" passed, 13/13 tests run
- [x] `python3 scripts/check-md-links.py` passes | evidence: 289 files, no broken links

## Assumptions
- [x] The test connects with the `default` ClickHouse user (as today), not the least-privilege ones | confirmed: Marta 2026-12-23
- [x] Making the check mandatory to merge is a GitHub branch rule and stays out | confirmed: Marta 2026-12-23

## Next step
PR 89 open. Waiting for `/confirm` and `/accept`, then merge.

## History
- 2026-12-23: definition.
