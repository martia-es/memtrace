---
id: T-20261218-target-link-layout
status: done
phase: Evaluación (objetivo de calidad por evaluador)
files:
  - dashboard/src/ui/components/OfflineTrendView.vue
  - tasks/T-20261218-target-link-layout.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 8041a3c598bc
sessions: 3f36ef96-5162-4342-9cc3-b7be2a944d4e
accepted_by: Marta
accepted_on: 2026-12-18
---
# Colocar el enlace «Target N % · Edit» fuera del pie de la tarjeta

## Request
"uy pero se ve muy feo!!" (captura de Quality trends): el enlace «Target 80% · Edit» está en el pie de la tarjeta de cada evaluador y aprieta los otros dos textos, que se parten en dos líneas («14 of 27 items / passed», «0.0 pp vs / previous run»).

## Clarifications
- none: cambio de una sola línea de maquetación en un fichero, sin cambio de comportamiento, estructura ni contrato; la petición y la captura de Marta ya dicen qué está mal y dónde se ve.

## Target shape
El enlace pasa de `.score-foot` a la fila del porcentaje (`.score-main`), alineado a la derecha, y el pie vuelve a tener solo sus dos textos en una línea:
```
52%  pass rate                  Target 80% · Edit
▓▓▓▓▓▓░░░░░░░░░|░░░░░░░
14 of 27 items passed      0.0 pp vs previous run
```

## Decisions
- Mismo componente `Button` (variante link, tamaño sm), mismo texto y mismo permiso; solo cambia de sitio.

## Acceptance criteria
- [x] El pie de la tarjeta vuelve a mostrar «N of M items passed» y la comparación sin partirse en dos líneas | evidence: el botón ya no está dentro de `.score-foot` (queda con sus dos textos, como antes de añadirlo) y está en `.score-main` con `margin-left: auto; white-space: nowrap`. **No visto en el navegador**: lo comprueba Marta tras `make dashboard`
- [x] El enlace de editar sigue visible solo con el permiso y abre el modal | evidence: `OfflineEvalPanel.test.ts` (2 pasan): con `evaluator:manage` se pulsa «Target 80% · Edit», se guarda y la marca pasa a 50 %; sin el permiso no hay enlace
- [x] `npm run typecheck` y `npm test` pasan en `dashboard/` | evidence: typecheck limpio; 128 ficheros, 1143 tests pasan

## Assumptions
- none

## Next step
Aprobar con `/approve T-20261218-target-link-layout`, mover el botón, probar y dar el plan de pruebas.

## History
- 2026-12-18 definición creada en el worktree `.worktrees/target-link-layout` (rama `fix/target-link-layout`).
