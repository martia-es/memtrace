---
id: T-20261217-span-tip-overflow
status: done
phase: Maintenance (UI)
files:
  - dashboard/src/ui/components/SpanTree.vue
approved_by: Marta
approved_on: 2026-12-17
fingerprint: 0ab8310a5d5c
sessions: 6cccd523-ad5b-4a95-9ab8-14f60b68ac86
accepted_by: Marta
accepted_on: 2026-12-17
---
# Span hover card: long values must not overflow

## Request
"Mira como se ve el modal": the hover card of a waterfall span with an error prints the whole
error on one line, spills out of its box and overlaps the Output panel on the right.

## Clarifications
- none: one CSS-only change in one file; no behaviour, structure or contract change, no alternative to choose.

## Target shape
In `.tip-facts` the value column (`dd`) wraps (`min-width: 0`, `overflow-wrap: anywhere`) and long
values are clamped in height, so the card keeps its fixed width and never overlaps other panels.
No new components or styles outside the existing card.

## Decisions
- CSS only in `SpanTree.vue`; the card keeps `CARD_WIDTH`.

## Acceptance criteria
- [x] A span with a long error shows the hover card inside its box (wrapped, clamped) | evidence: Marta checked the hover card in the dashboard on 2026-12-17 ("todo ok")
- [x] Short facts (latency, start) stay right-aligned | evidence: `text-align: right` kept on `dd`
- [x] `npm run typecheck` and `npm test` pass in `dashboard/` | evidence: vue-tsc clean; 1119 tests passed

## Assumptions
- [x] Error value clamped to ~6 lines with ellipsis (the full text is in the Output panel) | confirmed: Marta 2026-12-17

## Next step
Marta checks the hover card on a span with a long error; then `/confirm` and `/accept`.

## History
- 2026-12-17: defined.
