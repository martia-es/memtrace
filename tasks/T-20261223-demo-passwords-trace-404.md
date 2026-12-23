---
id: T-20261223-demo-passwords-trace-404
status: done
phase: Maintenance (Compose demo and query API)
review: human
files:
  - deploy/compose/docker-compose.yml
  - api/src/adapters/outbound/clickhouse/clickhouse-trace-repository.ts
  - api/tests/integration/clickhouse.test.ts
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 85f68933d47d
sessions: 3469f073-0989-4b5b-b49e-756a6590f734
accepted_by: Marta
accepted_on: 2026-12-23
---
# Fix the Compose demo passwords and the 404 when opening some traces

## Request
The external reviewer of `anhermon/awesome-agent-observability` PR #87 reported two bugs. The person: "primero arregla
lo de este repo y luego añadimos a la PR lo que falta".

## Clarifications
- Q: Which goes first, the repo bugs or the PR changes? | A: "primero arregla lo de este repo y luego añadimos a la PR lo que falta" | by: Marta

## Target shape
1. `x-clickhouse-passwords` in the Compose file also sets (dev-only values, like the others):
   `CLICKHOUSE_SYNC_PASSWORD`, `CLICKHOUSE_MAINTENANCE_PASSWORD`, `CLICKHOUSE_ROLLUP_PASSWORD`.
2. `GET /api/v1/experiments/{id}/traces/{traceId}` returns every span, also with nanosecond timestamps.
   Cause: the upper time bound is truncated to microseconds, so `Timestamp <= end` drops the last span
   (404 when it is the only one). Fix: add 1 µs to the upper bound in the three lookups.

## Decisions
- Scope is only these two bugs (request). The PR #87 changes are done afterwards, outside this repo.
- No change to the public contract, the data model or `docs-site/`.

## Acceptance criteria
- [x] `clickhouse-migrate` finishes in the Compose demo | evidence: `docker compose up clickhouse-migrate` on a clean volume: exit 0, applied up to 026
- [x] A trace with one span with nanosecond timestamp opens (integration test that fails without the fix) | evidence: failed before the fix, `clickhouse.test.ts` 34 passed after, throwaway ClickHouse
- [x] API typecheck and tests pass | evidence: `npm run typecheck` ok; `npm test` 1520 passed, 279 skipped

## Assumptions
- none

## Next step
Done: merged to main; PR #87 follow-up happens outside this repo.

## History
