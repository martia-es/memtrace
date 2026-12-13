# ADR-106: Hourly Totals for Overview and Errors

* **Status**: Accepted — implemented (2026-12-13)
* **Date**: 2026-12-13
* **Deciders**: MemTrace Core Team
* **Related**: [ADR-084](adr-084-data-protection-retention-masking-audit-and-export.md), [ADR-099](adr-099-deduplicated-span-storage.md), [ADR-025](../pricing/adr-025-model-pricing-catalog-sync.md)

## Context

The Overview and Errors screens aggregated raw spans on every request: with 1,000,000 traces, 30 days took 1.9 s and 1.1 s
(target: p95 under 500 ms). Span delivery is at least once (ADR-099), so a span can be stored twice until ClickHouse merges it.
Some figures also change after the insert: late spans, cost filled when a model reaches the catalog, topics classified later.

## Decision

* Each insert only **marks** its hour as changed (`overview_dirty_hours`, filled by a materialized view). Jobs that change stored
  figures (price sync, topic extraction, dedupe catch-up) add the same mark.
* A CronJob (`rollup-overview`, every minute) recomputes each marked, closed hour **from deduplicated spans** and replaces it in
  `overview_hours`. Totals are never incremented, so repeating anything is harmless.
* The API reads stored hours and computes live, from spans, the current hour, the partial hours at the ends of the range and every
  hour still marked. The same SQL builds both halves. A stopped job makes screens slower, never wrong.
* Counts, tokens, cost, traces and conversations are exact (`uniqExact` states). Latency percentiles are reservoir states (`quantilesIf`), the same method the raw queries use: identical below 8192 samples. t-digest was discarded because with few samples it returned the maximum as p95.
* Ranges whose chart points are under one hour (up to about 2.5 days) are computed from spans, as before. Longer charts use
  points of whole hours. Alerts always compute from spans.

## Alternatives

* **Materialized view that adds at insert**: immediate and cheap, but counts resent spans twice.
* **Periodic job without live computation**: simpler reads, but the newest data appears minutes late.
* **Approximate distinct counts**: not needed; exact sets are small enough at this volume.

## Consequences

* A span inserted twice, late or updated is reflected as soon as its hour is read.
* A failed child span that starts more than an hour after its failed parent may count both as separate errors.
* Stored topics outlive the 30-day expiry of `span_topics` until their hour is recomputed.
* Retention purge deletes the totals of purged hours. Both tables expire after 365 days.
* Breakdown and custom charts still aggregate raw spans.
