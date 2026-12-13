---
id: T-20261213-overview-totals
status: in_progress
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
- [ ] With the 1M test traces, Overview and Errors answer in under 500 ms at 24 h, 7 d and 30 d
- [ ] Traces, errors, spans, tokens and cost are identical to the raw calculation for the same range
- [ ] p50/p95/p99 and conversation count differ by at most 2 % from the raw calculation
- [ ] Error groups show the same counts, traces and conversations (same 2 % margin for conversations)
- [ ] A span sent twice does not change any total
- [ ] A new trace appears on the Overview on the next refresh
- [ ] A late span for a closed hour, a filled cost and a new topic show up within 2 minutes
- [ ] Purging a tenant's old traces also removes them from the totals
- [ ] Alerts give the same values as before
- [ ] Kustomize and Helm match; typecheck and tests pass
- [ ] Before/after report delivered and Marta has checked both screens in the browser

## Assumptions
- [ ] Charts whose points are under one hour (ranges of about 2.5 days or less, so 24 h) are still computed from the spans, as today
- [ ] Longer charts use points of whole hours (7 d: 3 h per point, 56 points instead of 60)
- [ ] The job runs every minute, as a new worker next to the existing ones
- [ ] The partial hour at the start of a range is computed from the spans, so ranges stay precise

## Next step
Wait for `/approve`. Note: `T-20261213-content-capture-default` (in progress) also edits
`clickhouse-trace-repository.ts`; whoever merges second rebases.

## History
