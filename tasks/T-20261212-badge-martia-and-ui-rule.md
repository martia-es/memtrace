---
id: T-20261212-badge-martia-and-ui-rule
status: done
phase: Dashboard UX
review: human
depends_on: T-20261212-conversation-traces-badge
files:
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/tests/ui/pages-and-components.test.ts
  - docs-site/platform/dashboard.md
  - docs/ui-conventions.md
  - CLAUDE.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 2fbad4b09006
sessions: cb55af82-a7e4-4803-88df-d3dbdcf77445
accepted_by: Marta
accepted_on: 2026-12-12
---
# Conversations as stacked rows with a discreet trace label, and martia as a project rule

## Request
"Hazlo si. ademas actualiza el CLaude.md para añadir la instruccion de que cada cambio de UI tiene que ser asi", then "No quiero que sea un button, quiero que sea una etiqueta discreta y que ademas cada fila se vea como varias filas apiladas para que se entienda que no es solo 1 dato si no el de todas las trazas de esa conversacion".

## Clarifications
- Q: Should the rule about the martia library be written in CLAUDE.md? | A: actualiza el CLaude.md para añadir la instruccion de que cada cambio de UI tiene que ser asi | by: Marta
- Q: Button or label? | A: No quiero que sea un button, quiero que sea una etiqueta discreta | by: Marta
- Q: Proposal 137 (stack only on rows with more than one trace, grey label, single trace flat)? | A: Eso me encanta! | by: Marta

## Target shape
Artboard 137 of the proposals artifact:
```
┌ s1  [24 traces]                Dec 11 11:48  5.7 ms  ● OK ┐
└┬──────────────────────────────────────────────────────────┬┘
 └──────────────────────────────────────────────────────────┘
┌ 4cc34140…  [1 trace]           Dec 11 11:48  240 µs  ● OK ┐
└───────────────────────────────────────────────────────────┘
```
The label is the dashboard `Pill` (martia), neutral, not clickable. Row click and double click behave as before.

New rule in `CLAUDE.md`:

> - Todo cambio de UI usa la librería de componentes martia (`@martia_es/*`) a través de `dashboard/src/ui/components/`; no se crean elementos ni estilos propios si ya existe un componente. Ver `docs/ui-conventions.md`.

## Decisions
- `Pill` replaces the custom button (clarifications 1 and 2).
- The stack has no library component, so it is page CSS with design tokens, noted in `docs/ui-conventions.md` (clarification 3).

## Acceptance criteria
- [x] The label is a non-clickable `Pill`; the button and its CSS are gone | evidence: ConversationsPage.vue diff; test "shows how many traces each conversation groups" passes
- [x] Only rows with more than one trace look stacked | evidence: same test (tr.stack only after the 3-trace row); not checked in a browser
- [x] Dashboard typecheck, tests and build pass | evidence: npm run typecheck ok; npm test 111 files, 1056 tests; npm run build ok
- [x] CLAUDE.md, docs-site and ui-conventions are updated | evidence: git diff of the three files

## Assumptions
- none

## Next step
Merge to main; the person checks it in the browser and accepts.

## History
