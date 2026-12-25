---
id: T-20261225-remove-chart-board
status: done
phase: Fase 1
files:
  - api/
  - dashboard/
  - docs-site/platform/dashboard.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-25
fingerprint: e89ad953854d
sessions: c6b7062b-0148-4ab8-9c18-ab2aa56141aa
accepted_by: Marta
accepted_on: 2026-12-25
---
# Quitar el tablero de tarjetas

## Request
"okay, quitalo y no lo pongas como punto pendiente en ningun lado" (Marta, 2026-12-25).

## Clarifications
- Q: ¿Quitar el tablero de `main`, subirlo y redesplegar API y dashboard? | A: okay, quitalo | by: Marta
- Q: ¿Se anota como pendiente o descartado? | A: no lo pongas como punto pendiente en ningun lado | by: Marta

## Target shape
`git revert -m 1 da706bac` (la tarea anterior se conserva como historial), se borra la línea F12 de `docs/backlog.md`, se fusiona en `main` y se ejecuta `make api dashboard`.

## Decisions
- Revertir la fusión en vez de borrar a mano: deja el código como estaba antes.

## Acceptance criteria
- [x] El código de API, dashboard y docs-site queda igual que antes del tablero. | evidence: git grep de getBoard/BoardConfig/chartboard en api/src, dashboard/src y docs-site: 0 ficheros
- [x] `docs/backlog.md` no menciona F12. | evidence: la línea F12 ya no está
- [x] Pasan las pruebas de API y dashboard. | evidence: api 1592 passed; dashboard 1244 passed (la primera pasada dio 6 fallos en un fichero que no se repitieron)

## Assumptions
- none

## Next step
Desplegado; falta `/accept`.

## History
- 2026-12-25 creada en `.worktrees/revert-board`, rama `revert/chart-board`.
