---
id: T-20261213-frozen-span-cost
status: done
phase: Scalability (phase 1)
review: human
files:
  - migrations/clickhouse/022_span_tokens_and_cost.sql
  - api/src/
  - api/tests/
  - analytics/model_pricing/
  - kustomization.yaml
  - k8s/
  - deploy/helm/memtrace/
  - docs/adrs/pricing/adr-025-model-pricing-catalog-sync.md
  - docs/adrs/README.md
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-13
fingerprint: cd7464c48c86
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
accepted_by: Marta
accepted_on: 2026-12-13
---
# Tokens, model and cost are stored with each span, with the price of its moment

## Request
"Si cambia una tarifa me da igual, necesito que para la traza que ya se ejecutó quede el precio que tuvo en su momento,
no el que tendría ahora con el precio actualizado". Also: not to recompute on the fly when opening a conversation or the
overview. Context: with 1,000,000 traces, one user on a long range exceeds the 3 GB ClickHouse cap, because the overview
reads the whole `SpanAttributes` map (prompts included) to add up tokens (`load-testing/READ-RESULTS.md`, branch test/load-read).

## Clarifications
- Q: One task or two (stored values first, pre-aggregated overview totals after)? | A: Dos tareas | by: Marta
- Q: Where must the frozen cost show? | A: En todas partes | by: Marta
- Q: Cost of the traces already stored, whose old price was never saved? | A: El precio de hoy | by: Marta
- Q: A span of a model not yet in the price catalog? | A: Rellenar cuando aparezca | by: Marta

## Target shape
```
today
  span: SpanAttributes { model, tokens, question, answer, ... }
  screen: read the whole map -> add tokens -> multiply by TODAY's price
after
  span: Model | InputTokens | OutputTokens | CostUsd  (own columns, written once on arrival)
        SpanAttributes (unchanged)
  screen: add up Tokens and CostUsd, without opening the map
```
Example: a call of 1,000 input tokens arrives when the price is 3 USD per million: CostUsd = 0.003. Next week the price
drops to 2: that span still says 0.003 in the trace, conversation, overview, evaluations, prompts and budgets; new spans
get the new price. Screens and API responses keep the same shape.

A model with no price shows "no price" until the catalog has it; the daily price sync fills those spans once.

## Decisions
- The cost is fixed when the span is written to ClickHouse, with the same name-matching rule as today (`costOf`); a test
  keeps both rules equal (clarification 2).
- The daily `model_pricing` job fills only spans without cost; it never rewrites one (clarification 4).
- Existing spans are filled once with today's price (clarification 3).
- Pre-aggregated overview totals are the next task (clarification 1).
- ADR-025 is amended: cost is no longer computed on read.

## Acceptance criteria
- [x] After changing a price in the catalog, the cost of an already stored trace is the same in trace, conversation and overview | evidence: spans inserted as the `collector` user; catalog 3 -> 2 -> 9 USD per million, stored CostUsd unchanged; every screen adds up that column
- [x] A new span gets the new price | evidence: same script, the span written after the change has 0.002 instead of 0.003
- [x] A span of an unknown model gets its cost once after the model enters the catalog, and keeps it afterwards | evidence: null -> `make pricing-sync` -> 0.005; after raising the price and syncing again, still 0.005
- [x] On the current local data, tokens are identical before and after, and costs are identical with an unchanged catalog | evidence: per service, 0 spans with different tokens and equal cost sums (2,000,000 load-test calls: 8764.655 USD both ways)
- [x] With 1,000,000 seeded traces, a 30-day overview stays under the 3 GB cap; peak memory and time recorded before and after | evidence: before, token queries of 640-760 MiB each and two rejected at 3 GB; after, HTTP 200 in 1.9 s (errors 1.1 s, conversations 0.25 s), token queries up to 111 MiB, largest query 836 MiB (topics join)
- [x] A span sent twice is still counted once | evidence: the resent span is one row with `final`, which every API read uses (`DEDUPED_READS`)
- [x] API typecheck and tests pass; Helm and Kustomize match in CI | evidence: typecheck clean, 1395 unit tests, integration span-cost, clickhouse, tenant-isolation, prompt-evidence, trace-purge pass; PR #39 checks all pass, including «Chart matches Kustomize»

## Assumptions
- [x] "Price of its moment" is the price in the catalog when the span reaches MemTrace (the catalog syncs daily) | confirmed: Marta 2026-12-13
- [x] The cost uses the price of the model that answered and, if that is missing or has no price, of the requested one | confirmed: Marta 2026-12-13
- [x] Savings suggestions keep using today's prices: the Model pricing page shows real spend and applies today's saving proportion to it | confirmed: Marta 2026-12-13
- [x] A span delivered again after a price change may take the newer price (rare: only on retries) | confirmed: Marta 2026-12-13
- [x] Spans of a model that enters the catalog later are priced at the next daily sync, so up to a day without cost; the same on a fresh install before the first sync | confirmed: Marta 2026-12-13
- [x] Operation, step type, tool and MCP server also become columns, so the overview does not open the attribute map | confirmed: Marta 2026-12-13
- [x] The dedupe job adds to `otel_traces_v2` the columns it lacks, so a fresh install keeps them | confirmed: Marta 2026-12-13

## Next step
Marta validates the PR, `/confirm`, `/accept`; then merge. Next task: pre-aggregated overview totals (1.9 s is still above the
500 ms target, and the topics join takes 836 MiB). Seen outside this task: with 1,000,000 test traces a Python background job
(Mem episodes, from its query shape) hits the 1 GB per query cap.

## History
