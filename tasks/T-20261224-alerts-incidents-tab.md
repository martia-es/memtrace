---
id: T-20261224-alerts-incidents-tab
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/pages/AlertsPage.vue
  - dashboard/src/ui/pages/IncidentsPage.vue
  - dashboard/src/ui/components/IncidentRegister.vue
  - dashboard/src/ui/router.ts
  - dashboard/tests/ui/alerts-page.test.ts
  - dashboard/tests/ui/incidents-page.test.ts
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: f98180f66350
sessions: b3cab951-7b61-4d29-a186-85b875c014ca
accepted_by: Marta
accepted_on: 2026-12-24
---
# Incidents as a tab inside Alerts, and aligned "Open incident" buttons

## Request
"Los botones de Open Incident tienen que estar mejor alineados. Además "incidents" (el tab) no puede llevar a otra página, tiene que abrirse dentro de la misma como "Alerts" e "history"."

## Clarifications
- Q: ¿Dónde pongo el botón «Open incident»? | A: "Alineado a la derecha (Recomendado)": al final de la columna ALERT, antes de TYPE, todos en la misma vertical y centrados en la fila | by: Marta
- Q: Al abrir Incidents dentro de Alerts, ¿qué se ve arriba? | A: "Arriba no cambia (Recomendado)": tarjetas de Alerts como en History; cifras y botones de incidentes dentro de la pestaña | by: Marta

## Target shape
```
Alerts                                            [New alert]
[Firing now] [Healthy] [Monthly cost budget]
[Alerts 7 | History | Incidents 1]

pestaña Incidents (?tab=incidents):
                                   [Recipients] [New incident]
[Open] [Next deadline] [Notified this year]
[tabla de incidentes]                        [ficha]

pestaña Alerts:
● Red team not run lately                    [Open incident] | Evaluation
● Red team resists at least 80%              [Open incident] | Evaluation
```

## Decisions
- The content of `IncidentsPage.vue` moves to `components/IncidentRegister.vue`; the page is deleted.
- The route `incidents` redirects to `alerts?tab=incidents`, keeping the query, so email links and saved links still work.

## Acceptance criteria
- [x] Clicking Incidents keeps the same page, header and cards | evidence: tests/ui/alerts-page `opens the incidents register inside the page` passes
- [x] `/e/:id/incidents?incident=X` opens the tab with that record | evidence: router redirect keeps the query; `?incident=` covered by tests/ui/incidents-page
- [x] "Open incident" opens the tab with the form filled from the alert | evidence: openIncident pushes ?tab=incidents&new=1&alert=; form opening covered by tests/ui/incidents-page
- [x] "Open incident" buttons are aligned on the same vertical line | evidence: Marta ran `/accept` after being asked to check it on http://localhost:8080 (not checked by me)
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: typecheck and build ok; full run 1234/1235, the one CustomChartsPanel failure is a 5 s timeout, 4/4 pass with --testTimeout=20000; alerts+incidents 52/52

## Assumptions
- [x] The Incidents tab count (open incidents) shows only after the tab has been opened, as today on the Alerts page it shows none. | confirmed: Marta 2026-12-24
- [x] `docs-site/` does not change: it already says Incidents is a tab of Alerts & budget. | confirmed: Marta 2026-12-24

## Next step
Marta checks the alignment on http://localhost:8080 (dashboard redeployed from this branch; Chrome extension not connected), then merge.

## History
