---
id: T-20261216-harness-views
status: done
phase: Observability for harnesses (4 of 4)
depends_on: T-20261216-harness-sandboxes
review: human
files:
  - dashboard/src/domain/custom-chart-vocabulary.ts
  - dashboard/src/ui/components/CustomChartsPanel.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/
  - docs-site/platform/dashboard.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: eaa638e54e8a
accepted_by: Marta
accepted_on: 2026-12-16
---
# Harness questions on the existing custom charts

## Request
"Haz el resto de tareas por favor" (Marta, 2026-12-16). Task 4 of 4, "saved views": a generic view that groups by any
core or dynamic field, with the harness's views being just templates.

## Clarifications
- Q: MemTrace already saves custom charts (group by and filter by any attribute) and reports. New store, extend them, or leave it out? | A: Ampliar los gráficos existentes | by: Marta
- Q: Four tasks in order, one branch each? | A: Seguidas, una rama por tarea | by: Marta

## Target shape
No new store, API or migration. Three starting questions in the chart builder, shown only when the harness sends their attributes:
```
Which tasks had commands refused?          bar   tool  count  group by weldon.task.id   filter weldon.sandbox.denied = true
How many commands ran in each sandbox?     bar   tool  count  group by container.name
How open was the network for commands?     pie   tool  count  group by weldon.sandbox.network
```
`ChartTemplate` gets `requiresAttributes`; the panel reads the attribute keys seen in `tool` steps to decide. They save, go into
reports and can be changed like any chart.

## Decisions
- Reuse custom charts instead of a new "saved views" store, so permissions, saving, reports and alerts come for free (Marta's answer).
- The templates are plain definitions; the query engine knows nothing about harnesses.

## Acceptance criteria
- [x] With `weldon.sandbox.denied` seen in tools, the builder offers "Which tasks had commands refused?"; without it, it does not. | evidence: custom-chart-vocabulary.test.ts: templatesFor without the attribute excludes it, with it includes it
- [x] The three questions produce a valid definition for the existing chart engine and can be saved. | evidence: custom-chart-vocabulary.test.ts: definitions checked (bar/pie, groupByAttribute, filters)
- [x] `dashboard`: `npm run typecheck`, `npm test`, `npm run build`. | evidence: typecheck clean, vitest 1086 passed, vite build OK

## Assumptions
- [x] 1. The "board" chart type (cards grouped by a field) is NOT in this task: it touches the query engine, reports, the report email and alerts, which all know the six current types. It is recorded as F12 in `docs/backlog.md`. | confirmed: Marta 2026-12-16
- [x] 2. The questions count commands as step type `tool`, which is what Weldon's bash steps are; another harness needs to send its commands the same way. | confirmed: Marta 2026-12-16

## Next step
Person validates (plan in chat), `/confirm`, `/accept`.

## History
- 2026-12-16 created in worktree `.worktrees/harness-views`, branch `feat/harness-views` (from `feat/harness-sandboxes`).
