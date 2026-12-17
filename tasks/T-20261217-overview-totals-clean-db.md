---
id: T-20261217-overview-totals-clean-db
status: done
phase: Maintenance (tests)
files:
  - api/tests/integration/overview-totals.test.ts
  - api/src/adapters/outbound/clickhouse/otel-traces-dedupe.ts
  - api/tests/adapters/otel-traces-dedupe.test.ts
approved_by: Marta
approved_on: 2026-12-17
fingerprint: 09c6ce6dd24c
sessions: c744bd71-e50f-4df5-8cb8-6e9343056d45
accepted_by: Marta
accepted_on: 2026-12-17
---
# Fix the overview-totals integration test on a clean database

## Request
"Investígalo": `overview-totals` (integration) fails on main with a clean database (140 traces instead of 120). Found while closing T-20261217-remove-topic-extraction; it fails with and without that task's changes.

## Clarifications
- Q: Cause found: on a clean DB `otel_traces` is a plain MergeTree (the dedupe Job of ADR-099 has not swapped in the ReplacingMergeTree), so the 20 traces resent by the test (60 spans) are counted twice. How do I fix it? | A: Test does the swap itself (OtelTracesDedupe.run() in beforeAll, idempotent) | by: Marta
- Q: Do I also run the rest of the integration tests on a clean database? | A: Yes, all of them, in a disposable ClickHouse container (podman); fix only what has this same cause, list the rest as pending | by: Marta
- Q: With the swap in the test, `harness.test.ts` ("reads the revision") fails: the Job copies missing columns to `otel_traces_v2` (created by migration 017) but does not update the expression of `Revision`, which migration 024 changed with MODIFY COLUMN. So after a fresh install plus dedupe, `Revision` ignores `vcs.ref.head.revision`. Also `prompt-evidence` fails on a clean DB for another cause (empty pricing catalog). How do we go on? | A: Extend the task (fix the Job too, with its test; the task is approved again) | by: Marta

## Target shape
1. `overview-totals.test.ts`: `beforeAll` runs `new OtelTracesDedupe(writer, config.database, { catchupHours: 24 }).run()` before inserting spans (already written).
2. `otel-traces-dedupe.ts`, `addMissingColumns`: besides adding missing columns, it also aligns the expression of columns that exist in both tables but differ (`MODIFY COLUMN name type KIND expression`), so `otel_traces_v2` ends up with the same MATERIALIZED/DEFAULT expressions as the live table before the copy and the swap.
3. `otel-traces-dedupe.test.ts`: a unit test with a case where `Revision` differs between the two tables and the Job issues the MODIFY.
Validation: in a disposable ClickHouse with migrations 001-025 applied, `CLICKHOUSE_INTEGRATION=1 npm run test:integration` passes `overview-totals` (120 traces, also on a second run) and `harness` after the swap. `prompt-evidence` ("prices the tokens") keeps failing on a clean DB (empty pricing catalog): listed as pending, not fixed here.

## Decisions
- Fix the test, not migrations or reads: the swap is an operation step by design (ADR-099), and migrations are plain SQL (see Clarifications).
- Fix the Job for the stale `Revision` expression in this same task, because the test fix exposes it on a clean DB (see Clarifications). `prompt-evidence` stays out: other cause.

## Acceptance criteria
- [x] `overview-totals` passes on a clean disposable ClickHouse (120 traces) | evidence: before the fix 140 vs 120 (2 of 3 tests failed); after, 3/3 pass on a fresh ClickHouse 24.8 with migrations 001-026
- [x] It still passes on a database where the swap was already done (second run) | evidence: second run on the same DB, overview-totals + harness: 7/7 pass
- [x] After the swap on a clean DB, `Revision` of `otel_traces` has the 024 expression and `harness` passes | evidence: `system.columns` shows `if(vcs.ref.head.revision != '', ...)`; harness 4/4 pass
- [x] Unit test of the Job covers a column whose expression differs | evidence: `npx vitest run tests/adapters/otel-traces-dedupe.test.ts` 12/12; `npm test` 1424 passed; `npm run typecheck` clean
- [x] Full integration suite run on a clean DB; failures with other causes listed as pending | evidence: 96 passed, 1 failed: `prompt-evidence` "prices the tokens" (empty `model_pricing` on a clean DB, needs `make pricing-sync`); 16 files skipped (they need Postgres, not run)

## Assumptions
- [x] The disposable ClickHouse is a podman container on its own port and password, deleted afterwards (never the cluster database) | confirmed: Marta 2026-12-17
- [x] Only the expression of MATERIALIZED/DEFAULT columns is aligned; types and codecs are not changed (a type change would be a migration decision) | confirmed: Marta 2026-12-17

## Next step
Definition changed (files and scope extended): Marta approves again with `/approve T-20261217-overview-totals-clean-db`, then I fix the Job.

## History
- Test fix written and passing on a clean DB (3/3). The container `ch-clean-test` (port 18123) is still running for the next step.
