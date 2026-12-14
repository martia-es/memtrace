---
id: T-20261214-report-delete
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/ReportCard.vue
  - dashboard/src/ui/components/MetricReportView.vue
  - dashboard/src/ui/pages/MetricsPage.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/report-view.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: b95697e1db11
sessions: f19764aa-12a6-4c75-b492-af103b1156bd
accepted_by: Marta
accepted_on: 2026-12-14
---
# Delete a report from the list and while editing

## Request
"Cuando estoy en reports deberia poder eliminar un report y en la UI no veo la opcion"

## Clarifications
- Q: A «Delete» button exists only inside an open report, outside edit mode. Where else should it appear? | A: Lista y edición (Recommended) | by: Marta

## Target shape
```
Reports list                      Report in edit mode
┌──────────────────────┐          Name            [Delete] [Cancel] [Save layout]
│ preview          [⋯] │  → menu: «Delete»
│ Name                 │
└──────────────────────┘
```
Both open the existing confirmation («Delete report "{name}"? Its saved charts are not affected.»).

## Decisions
- Use the existing `Menu`, `MenuItem`, `Button` and `Modal` components; the API (`DELETE /reports/:id`) does not change (clarification 1).

## Acceptance criteria
- [x] Each report card has a «⋯» menu with «Delete»; opening the menu does not open the report | evidence: test "deletes from the card menu without opening the report, and keeps it on cancel" passes
- [x] Confirming removes the report from the list; cancelling keeps it | evidence: same test (delete only after confirm); MetricsPage reloads the list on `deleted`
- [x] The «Delete» button is visible while editing the layout | evidence: test "deletes the report from edit mode after confirming" passes
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: typecheck clean, 111 files / 1042 tests passed, build finished (chunk size warning only)

## Assumptions
- [x] No design canvas proposal: it is a small change with existing components | confirmed: Marta 2026-12-14
- [x] If the delete request fails, the error is shown inside the confirmation dialog | confirmed: Marta 2026-12-14

## Next step
Not checked in a real browser. Marta: redeploy the dashboard, try it, then confirm the assumptions and accept.

## History
