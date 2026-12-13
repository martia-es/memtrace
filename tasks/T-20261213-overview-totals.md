---
id: T-20261213-overview-totals
status: done
phase: Scalability (phase 1)
depends_on: T-20261213-frozen-span-cost
review: human
files:
  - migrations/clickhouse/023_overview_totals.sql
  - api/src/
  - api/tests/
  - analytics/model_pricing/
  - analytics/topics/
  - kustomization.yaml
  - k8s/
  - deploy/helm/memtrace/
  - Makefile
  - docs/adrs/storage/
  - docs/adrs/README.md
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-13
fingerprint: f811049d9884
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
accepted_by: Marta
accepted_on: 2026-12-13
---
# Pre-aggregated hourly totals for Overview and Errors

## Request
"Dejar eso ya precalculado cuando se inserta todo, para que al abrir la vista de una conversación o overview no haya que
calcularlo al vuelo". Second of the two tasks (the first stored tokens, model and cost with each span). Target from the
scalability proposal: p95 < 500 ms. Today, 30 days with 1,000,000 traces: overview 1.9 s, errors 1.1 s, topics query 836 MiB.

## Clarifications
- Q: Spans can arrive twice, so adding at insert would count them twice. How fresh must the figures be? | A: "Al momento": closed hours come from stored totals, the last one is computed live | by: Marta
- Q: p95 latency and conversation counts cannot be added hour by hour without approximating. Is ~1-2 % acceptable? | A: Yes; traces, errors, tokens and cost stay exact | by: Marta
- Q: Which screens are in this task? | A: Overview (topics included) and Errors. Breakdown and custom charts stay out | by: Marta
- Q: Do we also compute hourly totals for traces already stored? | A: "Sí, todo" | by: Marta
- Q: Alerts use the same calculation as the overview; with stored totals their p95 would be approximate. What do they do? | A: Alerts stay as now, computed exactly over the spans | by: Marta
- Q: How will you check it with the 1M test traces in the local cluster? | A: A before/after report (figures and times at 24 h, 7 d, 30 d), and I open Overview and Errors in the browser | by: Marta

## Target shape
Same screens and same API response; only where the figures come from changes.

```
span arrives ─> otel_traces ──(marks the hour as "changed")──> dirty hours
                                                                 │
worker job, every minute: recomputes each changed hour from deduplicated spans
                                                                 v
                         hourly totals (per agent and service): traces, errors, spans, tokens, cost,
                         latency and conversation sketches, by model, by tool, by topic, error groups

Overview / Errors (30 d) = stored totals of closed hours + live query of what is not stored yet
```

Example, 30 days at 10:40: everything up to 10:00 is read from the totals (≤ 720 rows per service and series),
10:00–10:40 is read from the spans.

## Decisions
- Hours are recomputed whole from deduplicated data and replaced, never incremented: resent spans, late spans, late cost
  fill and topic classification cannot double count (clarification 1).
- Percentiles and unique conversations are stored as mergeable sketches; the rest are exact sums (clarification 2).
- Alerts, health probes and Mem keep calling the raw calculation (clarification 5).
- The migration backfills all stored spans, hour by hour so it fits the ClickHouse memory cap (clarification 4).
- Retention purge also deletes the totals of purged hours; the dedupe job keeps them consistent.
- The data model is recorded in an ADR under `docs/adrs/storage/` (project rule: data model change).

## Acceptance criteria
- [x] With the 1M test traces, Overview and Errors answer in under 500 ms at 24 h, 7 d and 30 d | evidence: HTTP through the deployed API, 20 requests each: max 172 ms (24 h), 137 ms (30 d); 7 d under 150 ms in 6 requests. After changing the percentile method (repository level, 1M): 30 d 208-259 ms, 7 d 140-149 ms; one first run right after rebuilding took 1.8 s (topics query, 800 MiB), not seen again. 2 of the first 36 requests, right after the restart, got 503 at 24 h (ClickHouse total memory cap; raw path, not reproduced in 80 more)
- [x] Traces, errors, spans, tokens and cost are identical to the raw calculation for the same range | evidence: 1M traces, repository raw vs stored at 24 h/7 d/30 d: no differing field, cost diff ≤ 6e-16; model/tool/topic counts identical
- [x] p50/p95/p99 and conversation count differ by at most 2 % from the raw calculation | evidence: after switching to reservoir states: 1M traces 7 d/30 d max latency diff 0.6 %; Marta's project (17 to 673 traces) 7/30/365 d no latency difference (t-digest gave p95 427 ms instead of 86 ms at 7 d); conversations identical
- [x] Error groups show the same counts, traces and conversations (same 2 % margin for conversations) | evidence: same run: current and previous periods identical; integration test with a propagated failure passes
- [x] A span sent twice does not change any total | evidence: tests/integration/overview-totals.test.ts inserts 60 spans twice; figures match the raw ones (throwaway ClickHouse 24.3)
- [x] A new trace appears on the Overview on the next refresh | evidence: current and dirty hours are computed live; the late-span integration test sees it before recomputing
- [x] A late span for a closed hour, a filled cost and a new topic show up within 2 minutes | evidence: integration test (late span, immediate); price fill and topic insert each add an hour mark (run on throwaway ClickHouse); job runs every minute and did 735 hours in 38 s
- [x] Purging a tenant's old traces also removes them from the totals | evidence: tests/integration/overview-totals.test.ts purge case: stored equals raw before and after recomputing
- [x] Alerts give the same values as before | evidence: alerts call getOverview without `stored`, so the raw calculation; alert tests pass in npm test (1398 passed)
- [x] Kustomize and Helm match; typecheck and tests pass | evidence: PR #42 check "Chart matches Kustomize" pass; typecheck clean; npm test 1398 passed; overview-totals, clickhouse, tenant-isolation and trace-purge integration tests 51 passed
- [x] Before/after report delivered and Marta has checked both screens in the browser | evidence: report given in chat; Marta in chat 2026-12-13: "Todo bien, cierra y mergea las PRs"; dashboard logs show the Overview and Errors requests all 200

## Assumptions
- [x] Charts whose points are under one hour (ranges of about 2.5 days or less, so 24 h) are still computed from the spans, as today | confirmed: Marta 2026-12-13
- [x] Longer charts use points of whole hours (7 d: 3 h per point, 56 points instead of 60) | confirmed: Marta 2026-12-13
- [x] The job runs every minute, as a new worker next to the existing ones | confirmed: Marta 2026-12-13
- [x] The partial hour at the start of a range is computed from the spans, so ranges stay precise | confirmed: Marta 2026-12-13
- [x] The history is filled by the job on its first run (the migration only marks the hours), not inside the migration | confirmed: Marta 2026-12-13
- [x] Conversation counts are exact, not approximate (only latency percentiles are estimates) | confirmed: Marta 2026-12-13
- [x] Latency percentiles are stored with the same sampling method as the raw query (reservoir), not t-digest: exact on small projects, a slower first query (~220 ms instead of ~70 ms at 30 d with 1M traces) | confirmed: Marta 2026-12-13
- [x] A failed child starting more than an hour after its failed parent may count as two errors | confirmed: Marta 2026-12-13
- [x] Topics older than the 30-day expiry of `span_topics` stay in the stored hours until recomputed | confirmed: Marta 2026-12-13

## Next step
Merge PR #42 (ok from Marta). The assumptions and the acceptance are Marta's to give.
Measured at repository level: overview 30 d 1390 -> 67 ms, errors 608 -> 91 ms; 7 d 351 -> 57 and 315 -> 102 ms; 24 h unchanged (~125 ms).

Incident (2026-12-13): a broken `sed` re-ran migrations 001-014 on the real local database and emptied `ExperimentId` in
`eval_items` / `eval_scores`; restored with the backfill job. A copy of the damaged state is in `memtrace_safety`.

## History
