---
id: T-20261214-remove-compare-agents
status: done
phase: Dashboard UX
files:
  - dashboard/src/
  - dashboard/tests/
  - docs-site/platform/dashboard.md
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 0ae98686e363
sessions: 258ef64c-07f1-4b67-9603-74dc1526bf81
accepted_by: Marta
accepted_on: 2026-12-14
---
# Remove the «Compare agents» view

## Request
«La vista "Compare agents" creo que no tiene sentido [...] comparar 2 agentes diferentes no aporta nada».
«Si. Si hubiese en el backend algo específico para esto quítalo también».

## Clarifications
- Q: ¿Quieres que elimine la vista «Compare agents» (menú, página, textos y documentación), haciendo que los enlaces antiguos lleven a Overview? | A: si. Si hubiese en el backend algo especifico para esto quitalo tambien | by: Marta

## Target shape
- Menu Analytics: Breakdown, Charts, Reports (no «Compare agents»).
- `/overview/compare` and `/overview?tab=compare` open Overview.
- Deleted: `AgentCompareView.vue`, `domain/agent-compare.ts`, its test, and the texts only it used.
- Breakdown hint no longer mentions «Compare agents».
- Docs (`dashboard.md`, `ui-conventions.md`) no longer describe the view.
- Backend: no change. Nothing in `api/` is specific to this view; `getOverviewForExperiment`
  is also used by the assistant summary, so it stays.
- Kept: «Compare runs» (offline evaluation) and Breakdown.

## Decisions
- Remove the whole view, old links go to Overview (clarification 1).

## Acceptance criteria
- [x] No «Compare agents» in the menu; old links open Overview | evidence: menu entry removed from MainLayout; a temporary vitest resolved /e/x/overview/compare to `overview` (1 passed); not checked in a browser
- [x] `npm run typecheck`, `npm test`, `npm run build` pass in `dashboard/` | evidence: all three pass; 111 test files, 1057 tests
- [x] No references left to the view in code or docs | evidence: grep for agent-compare, «Compare agents», overview-compare and nav.compare finds only the redirect comment; check-md-links OK (175 files)

## Assumptions
- none

## Next step
UI-only change: merge to main, then Marta's acceptance.

## History
