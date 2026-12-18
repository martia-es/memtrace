---
id: T-20261218-integration-serial
status: done
phase: Maintenance (tests)
depends_on: T-20261217-integration-clean-db
files:
  - api/vitest.config.mts
  - api/package.json
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 22fe370084bb
sessions: e6762f92-beef-4ffd-914e-9ff50a118bca
accepted_by: Marta
accepted_on: 2026-12-18
---
# Integration suite runs its files one after another

## Request
Follow-up of T-20261217-integration-clean-db. About 1 in 8 full runs of `npm run test:integration` fails at random (`alerts` "counts the emails sent since a moment", `experiment-id-backfill` 5 s timeout) because the 31 files run in parallel against one shared Postgres and ClickHouse. Marta: "abrelas" (open the pending tasks).

## Clarifications
- Q: How do we fix the intermittent failures of `alerts` and `experiment-id-backfill`? | A: Run the integration files in series (not a database per file, not patching only the two tests) | by: Marta
- Q: How do you check it is fixed? | A: 10 full runs in a row, all green, on a disposable ClickHouse and Postgres | by: Marta

## Target shape
- `api/package.json`: `test:integration` runs vitest with `--no-file-parallelism` (files one after another), so the unit suite `npm test` keeps its parallelism. Alternative if the flag is not enough: `fileParallelism: false` in `api/vitest.config.mts` only when `CLICKHOUSE_INTEGRATION` is set.
- No change to test files or production code.
- Commands: `npm run test:integration` (same as before, only slower).

## Decisions
- Series, not a database per file: a per-file database touches the 31 files and the setup for a flaw that series removes (see Clarifications).

## Acceptance criteria
- [x] `npm run test:integration` runs the files in series | evidence: script now `vitest run --no-file-parallelism tests/integration` (api/package.json)
- [x] 10 consecutive full runs on a disposable ClickHouse 24.8 + Postgres 16 all pass | evidence: 10 of 10 runs 257 passed, 6 skipped; 15-25 s each after a 55 s first run (previous 1-in-8 failure did not appear)
- [x] `npm test` (unit) keeps running in parallel and passes | evidence: 1424 passed, 263 skipped; its script is unchanged

## Assumptions
- [x] I used the CLI flag in `package.json` (first option of Target shape), not `vitest.config.mts`, so `npm test` is untouched | confirmed: Marta 2026-12-18
- [x] I applied the migrations by hand to the disposable containers (`clickhouse-client --multiquery`, `psql`), deleted afterwards | confirmed: Marta 2026-12-18

## Next step
Marta validates (test plan in the hand-over message), `/confirm`, `/accept`; then merge `test/integration-serial` to main.

## History
