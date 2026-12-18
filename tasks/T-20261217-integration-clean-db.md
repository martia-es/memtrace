---
id: T-20261217-integration-clean-db
status: done
phase: Maintenance (tests)
files:
  - api/tests/integration/prompt-evidence.test.ts
  - api/tests/integration/
  - api/vitest.config.mts
approved_by: Marta
approved_on: 2026-12-18
fingerprint: e568cd6af58d
sessions: c744bd71-e50f-4df5-8cb8-6e9343056d45, e6762f92-beef-4ffd-914e-9ff50a118bca
accepted_by: Marta
accepted_on: 2026-12-18
---
# Integration suite passes on a clean database

## Request
Follow-up of T-20261217-overview-totals-clean-db. Two things were left pending: `prompt-evidence` ("prices the tokens of the LLM calls") fails on a clean ClickHouse because `model_pricing` is empty, and the 16 integration files that need Postgres (`POSTGRES_INTEGRATION_URL`) were not run on a clean database. Marta: "sip" (open the tasks).

## Clarifications
- Q: How do I fix `prompt-evidence` ("prices the tokens"), which fails on a clean DB because `model_pricing` is empty? | A: The test seeds its own pricing catalogue (no dependency on `make pricing-sync` or the network) | by: Marta
- Q: Do I run the 16 Postgres integration files on a clean database? | A: Yes, with a disposable Postgres (podman) and its migrations; fix what is clean-database related, list the rest as pending | by: Marta
- Q: The full suite on a clean DB has 4 failures in files that pass alone (alerts, clickhouse revision, experiment-id-backfill, plus prompt-evidence). Cause: the table swap that `overview-totals` does in its `beforeAll` (previous task) runs while other files write to `otel_traces`. Fixing it well means doing the swap once before all tests (vitest `globalSetup`), which needs `api/vitest.config.mts`, outside the task's files. Extend the task? | A: Yes, globalSetup (task is approved again) | by: Marta

## Target shape
- `tests/integration/global-setup.ts` (new): when `CLICKHOUSE_INTEGRATION` is set, runs `OtelTracesDedupe.run()` once before any test file (idempotent). `api/vitest.config.mts` registers it as `globalSetup`. The swap leaves `overview-totals.test.ts` (its `beforeAll` goes back to no swap).
- `prompt-evidence.test.ts`: before inserting spans, the test inserts the `gpt-4o` price it needs into `model_pricing` (the span cost is fixed at insert time with the store's catalogue), and removes it afterwards.
- Run `npm run test:integration` with a disposable ClickHouse 24.8 and a disposable Postgres (both podman, own ports and passwords, deleted afterwards), migrations applied from `migrations/`.
- Any other failure caused by a clean database is fixed in its test; the rest goes to the task's pending list. No production code changes.

- Q: Criterion 3 (the whole suite passes at once and on a second run) is not fully met: 1 of 8 runs fails intermittently under parallel load. How do we close the task? | A: Narrow the criterion: it passes with no failure caused by the clean database; the intermittent failure goes to a new task | by: Marta

## Decisions
- Seed the catalogue in the test (see Clarifications), not in migrations: the catalogue is operational data synced from LiteLLM (ADR-025).

## Acceptance criteria
- [x] `prompt-evidence` passes on a clean ClickHouse | evidence: fresh ClickHouse 24.8 (empty `model_pricing`), full suite: prompt-evidence passes; the seeded price is removed at the end (`model_pricing` and `model_price_lookup` back to 0 rows)
- [x] The 16 Postgres files have been run on a clean Postgres + ClickHouse | evidence: Postgres 16 with migrations 001-058 applied, `POSTGRES_INTEGRATION_URL` set: 257 tests passed, 6 skipped, 0 files skipped for lack of Postgres
- [x] The full integration suite passes at once on a clean ClickHouse + Postgres, with no failure caused by the clean database; the intermittent failure under parallel load is left to a task of its own | evidence: 7 of 8 consecutive runs 257/257 (and 3 of 3 before the last fix); 1 of 8 failed with 2 intermittent tests (`alerts` "counts the emails sent since a moment": 7 vs 8; `experiment-id-backfill` timed out at 5 s), listed as pending in Next step
- [x] Failures with a clean-database cause are fixed; any other is listed as pending | evidence: fixed the swap race (globalSetup), the empty price catalogue, `Date.now()` stamps shared between files that clean up by `LIKE`, the evaluator cost refresh touching other files' experiments (`alerts`), and migration 051 re-run racing deletes (`retention-audit`, now under `LOCK TABLE organizations`); `npm run typecheck` clean, `npm test` 1424 passed

## Assumptions
- [x] Disposable containers on their own ports and passwords, deleted afterwards (never the cluster databases) | confirmed: Marta 2026-12-18
- [x] If a Postgres failure needs production code to fix, I stop and ask before touching it (none did: only tests changed) | confirmed: Marta 2026-12-18
- [x] The price seed lives in the `globalSetup` (not in `prompt-evidence.test.ts` as first written): it needs `model_price_lookup`, a Join table, and a per-file seed would race with other files | confirmed: Marta 2026-12-18
- [x] The seed only happens if `model_pricing` has no `gpt-4o`, so a cluster with a real catalogue is left untouched | confirmed: Marta 2026-12-18
- [x] Each Postgres test file now builds its `stamp` with a random suffix (12 files) because files started in the same millisecond deleted each other's users | confirmed: Marta 2026-12-18

## Next step
Marta validates, runs `/confirm` and `/accept`; then merge `test/integration-clean-db` to main. Pending, not fixed here: ~1 in 8 full runs fails intermittently under parallel load (`alerts` "counts the emails sent since a moment", `experiment-id-backfill` 5 s timeout); the files share one Postgres/ClickHouse and run in parallel. A real fix is a task of its own (per-file databases or serial integration run).

## History
