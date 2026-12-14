---
id: T-20261214-remove-charts-page
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/router.ts
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/pages/MetricsPage.vue
  - dashboard/src/ui/pages/ChartCatalogPage.vue
  - dashboard/src/ui/components/CustomChartsPanel.vue
  - dashboard/src/ui/components/MetricReportView.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/
  - docs-site/platform/dashboard.md
  - docs-site/platform/alerts.md
  - docs-site/platform/api.md
  - docs/ui-conventions.md
  - docs/roadmap.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 5908338d83be
sessions: 754f42af-8283-4e8d-9add-719f2c6a3f62
accepted_by: Marta
accepted_on: 2026-12-14
---
# Remove the Charts page: everything is done from Reports

## Request
"Creo que ya no hace falta la pantalla UI de charts porque es mas comodo hacerlo directamente todo desde
Reports" / "No, hazlo directamente en el codigo" (no visual proposal first).

## Clarifications
- Q: Remove Charts from the menu, moving "delete saved charts" to the "Saved" tab of the Reports panel, hanging Data catalog from Reports and redirecting old links to Reports. Do you want a visual proposal first? | A: No, hazlo directamente en el codigo | by: Marta

## Target shape
```
Analytics
  └ Reports                      (no "Charts" entry)
Reports list        [Data catalog]  [+ New report]
Report › edit › + Chart/KPI › side panel
  Create new | Saved
                 Errors per day        [🗑]   ← asks for confirmation
                 Cost by model         [🗑]
/overview/charts, ?tab=custom  →  /overview/reports
/overview/catalog              →  same page, breadcrumb Analytics › Reports › Data catalog
```

## Decisions
- The request and clarification set the menu, the delete action, the catalog and the redirects.
- The API, the database and saved charts do not change: reports and alerts keep using them.
- CustomChartsPanel keeps only its embedded mode; the standalone builder and saved-charts grid are deleted.

## Acceptance criteria
- [x] The sidebar has no Charts entry | evidence: `overview-charts` entry removed from NAV in MainLayout.vue; grep `nav.charts` in dashboard/src is empty
- [x] A saved chart can be deleted from the "Saved" tab, after a confirmation | evidence: report-view.test.ts «deletes a saved chart from the Saved tab only after confirming»
- [x] Data catalog opens from the Reports list and its breadcrumb points to Reports | evidence: button `catalog-link` in MetricsPage.vue, crumb to overview-reports in ChartCatalogPage.vue; typecheck passes (not clicked in a browser)
- [x] Old Charts links land on Reports | evidence: charts-redirect.test.ts; LEGACY_TABS.custom points to overview-reports
- [x] docs-site no longer mentions a Charts page | evidence: grep `Charts page|in Charts|› Charts` in docs-site/platform is empty; check-md-links OK
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: typecheck clean, 1052 tests pass, build ok

## Assumptions
- [x] The delete confirmation warns that the chart disappears from every report and that alerts on it stop measuring | confirmed: Marta 2026-12-14
- [x] The Data catalog link is a button in the header of the Reports list | confirmed: Marta 2026-12-14

## Next step
Marta validates the branch feat/remove-charts-page in the browser, `/confirm`, `/accept`; then merge to main.

## History
