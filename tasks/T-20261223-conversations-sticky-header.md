---
id: T-20261223-conversations-sticky-header
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/pages/ConversationsPage.vue
approved_by: Marta
approved_on: 2026-12-23
fingerprint: b40e41561e49
sessions: cbed8de4-3073-49e9-8cd2-1a5c55f26bd2
accepted_by: Marta
accepted_on: 2026-12-23
---
# Las cabeceras fijas de Conversations salen en blanco

## Request
"fijate en la tabla que la columna de "First input" y "Turns" tienen el fondo blanco, corrigelo"

## Clarifications
- none: un solo archivo y solo cambia el color; la cabecera debe verse como las demás, no hay alternativas que elegir.

## Target shape
`th.col-turns` y `th.col-input` usan el mismo fondo que el resto de cabeceras (el de `.martia-table th`),
en tema claro y oscuro. Las celdas del cuerpo no cambian.

## Decisions
- La causa es `.col-turns, .col-input { background: var(--mt-card) }`, que pisa el fondo de cabecera de la librería.
- Cambio visual sencillo: se fusiona directo a main (CLAUDE.md).

## Acceptance criteria
- [x] Las cabeceras Turns y First input tienen el mismo fondo que Last output | evidence: Marta lo comprobó en el dashboard desplegado: "Todo ok"
- [x] Al hacer scroll horizontal las columnas fijas siguen siendo opacas | evidence: Marta lo comprobó en el dashboard desplegado: "Todo ok"

## Assumptions
- none

## Next step
CSS aplicado, fusionado a main (e36a157) y desplegado. `npm test`: 1147 passed. `typecheck` y `vite build`
fallan en local (typecheck: falta `read-excel-file` en node_modules, ajeno a este cambio); la imagen Docker compila.
Falta la comprobación visual de Marta (Chrome no estaba conectado).

## History
