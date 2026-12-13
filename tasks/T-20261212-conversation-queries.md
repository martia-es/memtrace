---
id: T-20261212-conversation-queries
status: done
phase: Scalability (phase 1)
review: human
files:
  - migrations/clickhouse/021_conversation_time_range.sql
  - api/src/
  - api/tests/
  - kustomization.yaml
  - k8s/20-clickhouse.yaml
  - k8s/30-clickhouse-migrations.yaml
  - k8s/config/
  - deploy/helm/memtrace/
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 2e97496e2e56
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
accepted_by: Marta
accepted_on: 2026-12-13
---
# Conversation queries stop reading a whole year, and ClickHouse gets a memory cap

## Request
"1. Ok vamos a arreglarlo 2. Ok 3. Ok. Vamos con todo y el tope" after the read load test ran ClickHouse out of memory with
1,000,000 traces (the conversation list used 2.16 GiB per query). This task is fix 1 plus the cap.

## Clarifications
- Q: Order of the three fixes? | A: Vamos con todo y el tope (proposed order: cap and conversation list, then columns, then rollups) | by: Marta
- Q: Cap of 1 GB per query and 3 GB for ClickHouse in total? | A: ok | by: Marta
- Q: How do we know the dates of each conversation? | A: Tabla de fechas | by: Marta

## Target shape
```
new table memtrace.conversation_time_range (experiment, conversation, first span, last span)
  filled by a materialized view on otel_traces; the migration also backfills existing rows
conversation list / detail / transcript / tree
  before: search the last 365 days
  after:  search only between those two dates
ClickHouse
  per query: 1 GB   ·   whole server: 3 GB      (Helm: configurable in values.yaml)
```
The screens and their figures do not change. A query over the cap fails with an error instead of taking ClickHouse down.

## Decisions
- Auxiliary table, same pattern as `otel_traces_trace_id_ts` (clarification 3).
- Columns for tokens/model and pre-aggregated totals are two later tasks (clarification 1).

## Acceptance criteria
- [x] Conversation figures are identical before and after on the current local data | evidence: temporary test comparing the old and new repository on the local data (list, detail, usage, messages, turns): equal
- [x] With 1,000,000 seeded traces, a conversation list over the last hour uses under 200 MB (`system.query_log`) | evidence: system.query_log, list + usage over the last hour: 52 MiB, 21 MiB read, 51 ms (before: 878 MiB, 834 MiB read, 1069 ms)
- [x] A query over 1 GB fails and ClickHouse does not restart | evidence: SELECT groupArray(number) FROM numbers(3e8) → Code 241, maximum 1.00 GiB; restartCount 0
- [x] Erasing traces also erases their rows in the new table | evidence: ClickHouseTracePurger on the 1M test project: 333337 rows in conversation_time_range → 0
- [x] API typecheck and tests pass; Helm and Kustomize match in CI | evidence: typecheck clean, 1395 tests passed, build:worker ok; PR #38 checks all pass, including «Chart matches Kustomize»

## Assumptions
- [x] The new table expires with the same TTL ceiling as the traces | confirmed: Marta 2026-12-13
- [x] No ADR: it is an auxiliary index, not a new store or contract | confirmed: Marta 2026-12-13
- [x] The Collector user may also read ServiceName, ExperimentId and ConversationId (no content), which the new view needs | confirmed: Marta 2026-12-13
- [x] A conversation missing from the dates table is searched in the whole retention, as before | confirmed: Marta 2026-12-13
- [x] The docs-site operations guide is not updated (outside `files`); the Helm limits are explained in values.yaml | confirmed: Marta 2026-12-13

## Next step
Marta validates PR #38, `/confirm`, `/accept`; then merge. Seen on the way, outside this task: `load-testing/load_gate.py`
fails on main (imports `otel.factory`, gone since the SDK refactor); bulk-loading 1M test traces can hit the 3 GB server cap.

## History
