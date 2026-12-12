---
id: T-20261212-spend-card-compact
status: in_progress
phase: Dashboard UX
files:
  - dashboard/src/ui/components/CostTrendCard.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/overview-goals.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 182d2a181c71
sessions: 15450d92-1c1d-4404-a703-47b3dcfd1113
---
# Compact «Spend this month» card

## Request
"este componente se ve bastante feo y mal, tenemos que mejorarlo" (screenshot of Overview › Summary › Spend this month).

## Clarifications
- Q: What do we do with the oversized chart? | A: Compacta con EChart (Recommended) | by: Marta
- Q: What does the card show when the month has no spend? | A: Estado vacío (Recommended) | by: Marta
- Q: Is proposal 74 on the design canvas OK to implement? | A: ok | by: Marta

## Target shape
Proposal 74 (`CosteCompacto`) in https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD.
- With spend: header, three stats, summary line, `EChart` of 220 px (cumulative spend, dotted projection, budget line, bars per day, tooltip per day, Y axis with cents).
- `spentUsd` is 0: header, three stats and a short empty message; no chart, legend or projection text.
- «Where it goes» is unchanged.

## Decisions
- Use the existing `EChart` component instead of the hand-made SVG (clarification 1).
- `domain/cost-trend.ts` does not change: states and forecast rule stay as they are.

## Acceptance criteria
- [ ] With spend, the chart is 220 px high, text is normal size and Y labels are not repeated
- [ ] Hovering a day shows the day's cost and the total
- [x] With zero spend there is no chart, only the empty message | evidence: test "shows the figures without a chart while the month has no spend" passes
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: typecheck clean, 111 files / 1057 tests passed, build finished (chunk size warning only)

## Assumptions
- [ ] The «Today» line is kept; the budget crossing dot is dropped (the chart has no MarkPoint part); the date stays in the summary text
- [ ] With no spend the state pill reads «No spend yet», as drawn in proposal 74
- [ ] The «{amount} projected» label at the end of the line is dropped (and its string); the figure is in the stats and the tooltip

## Next step
Marta checks the chart in the browser (height, Y labels, tooltip); then tick those criteria and merge.

## History
