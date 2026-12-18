---
id: T-20261218-trends-redesign
status: done
phase: F8 Operación en producción
review: human
files:
  - dashboard/src/ui/pages/TrendsPage.vue
  - dashboard/src/ui/pages/TrendsComparePage.vue
  - dashboard/src/ui/pages/RunsPage.vue
  - dashboard/src/ui/components/OfflineEvalPanel.vue
  - dashboard/src/ui/components/OfflineTrendView.vue
  - dashboard/src/ui/offline-eval-chart-option.ts
  - dashboard/src/ui/router.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: afebc38194f7
sessions: a6ede865-a559-4f7b-a3d4-16579c25eed6
accepted_by: Marta
accepted_on: 2026-12-18
---
# Rediseño de Evaluations › Quality trends

## Request
"quiero diseñarla y orientarla mejor" (la vista `/e/<exp>/evaluations/trends`, hoy una sola tarjeta `OfflineEvalPanel`
con tres modos: tendencia, una run, comparar dos).

## Clarifications
- Q: ¿Qué pregunta debe responder la vista al abrirla? | A: «¿Mi agente mejora o empeora?» (veredicto por evaluador arriba, tendencia debajo) | by: Marta
- Q: ¿Qué funciona peor hoy? | A: Poca jerarquía, los 3 modos se mezclan, falta contexto, estética/consistencia | by: Marta
- Q: ¿Propuesta antes de código? | A: Sí, propuesta primero en el artifact (CLAUDE.md); no se toca código hasta validarla | by: Marta
- Q: ¿Alcance? | A: Solo UI con los datos actuales; sin endpoints ni campos nuevos | by: Marta
- Q: ¿Qué pasa con los modos run y comparar? | A: Quality trends es siempre la tendencia; abrir una run o comparar lleva a una vista de detalle propia (con su URL), no a un modo dentro de la tarjeta | by: Marta

## Target shape
Propuesta A del artifact (board 148, https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD), ruta `/evaluations/trends`:

```
Evaluations › Quality trends
[Dataset ▾] [Rango ▾] [Comparar con ▾ run anterior]     9 runs · última a3f9c1e (16 dic)
┌ ⚠ Mixto: Correctness y Tone mejoran, Faithfulness bajó 9 pts y está 9 bajo su objetivo ┐
┌ Correctness ┐ ┌ Faithfulness ┐ ┌ Tone ┐   ← tarjeta por evaluador: pass rate, ▲▼ vs comparación,
│ 88% ▲4 pts  │ │ 76% ▼9 pts   │ │ 94%  │      sparkline con objetivo, «sobre/bajo objetivo»
Gráfica «Pass rate por run» (una línea por evaluador, objetivo punteado)
Tabla de runs (commit, fecha, % por evaluador) → clic abre el detalle de la run
```
Run y Comparar pasan a vistas de detalle con su propia ruta; Trends deja de tener modos.

## Decisions
- Propuesta A elegida por Marta (board 148).
- Comparación por defecto: última run frente a la run anterior del mismo dataset; selector «Comparar con» (run anterior, media del rango, run concreta). Respuesta de Marta: «ok».
- Veredicto de la cabecera calculado en el cliente a partir de las runs y los objetivos de las score configs que ya se leen (sin API nueva).
- Detalle de run y comparación como páginas propias; `?compare=a,b` sigue funcionando (enlaza a la nueva ruta de comparación).
- Solo componentes de `dashboard/src/ui/components/` y tokens `--mt-*`; colores planos.

## Acceptance criteria
- [ ] Al abrir la vista se ve el veredicto, una tarjeta por evaluador, la gráfica y la tabla de runs | evidence: typecheck y build OK, pero NO visto en navegador (la extensión de Chrome no conectó); pendiente de la prueba de Marta
- [x] Las flechas comparan con la run anterior por defecto y el selector cambia la referencia | evidence: vitest `summarizeEvaluators · comparison reference` (previous, average, run, sin referencia); el selector en pantalla no se ha visto
- [x] Clic en una run abre su detalle en una ruta propia; Compare runs abre la comparación en otra | evidence: vitest evaluation-pages (Compare runs → `trends-compare` con `?compare=`); el clic en una run (→ `dataset-run`) solo por código, no probado
- [ ] Los enlaces antiguos (`?compare=`, `?tab=offline`) siguen funcionando | evidence: redirección en `beforeEnter` del router; sin test ni prueba en navegador
- [x] `npm run typecheck`, `npm test` y `npm run build` en `dashboard/` pasan; `docs/ui-conventions.md` y `docs-site/platform/dashboard.md` actualizados | evidence: typecheck OK, npm test 1132 tests OK, build OK, check-md-links OK

## Assumptions
- [x] Al leer el código: el detalle de una run ya tiene página propia (`dataset-run`), así que el clic en una run va ahí y no se crea ruta nueva; solo la comparación gana ruta (`evaluations/trends/compare`, página `TrendsComparePage.vue`). Los archivos `OfflineTrendView.vue`, `offline-eval-chart-option.ts`, `RunsPage.vue` (enlace de «Compare runs») y `TrendsComparePage.vue` se añaden a `files` | confirmed: Marta 2026-12-18
- [x] `OfflineRunView.vue` queda sin uso en Trends; no se borra en esta tarea | confirmed: Marta 2026-12-18
- [x] Se mantiene la lista «Needs attention» (ya existe y no estaba en el mock) bajo el veredicto | confirmed: Marta 2026-12-18
- [x] La gráfica «pasados vs fallados de la última run» se retira de Trends (el mock no la tiene); la de media de score se mantiene solo si hay evaluadores numéricos | confirmed: Marta 2026-12-18
- [x] El `node_modules` del worktree es un enlace simbólico al del checkout principal (solo para probar; no se versiona) | confirmed: Marta 2026-12-18
- [x] «Media del rango» se calcula sobre las runs completadas dentro del rango de tiempo de la página | confirmed: Marta 2026-12-18

## Next step
Marta valida en el dashboard (plan de pruebas en el mensaje), ejecuta `/confirm` y `/accept`; luego se fusiona `worktree-trends-redesign` a main.

## History
- 2026-12-18 definición inicial; aclaraciones de orientación, alcance y modos.
- 2026-12-18 propuestas 148–150 en el artifact; elegida la A y fijada la comparación por defecto.
- 2026-12-18 implementado: panel solo tendencia, selector «Comparar con», tabla con % por evaluador, ruta `trends-compare`, docs. Falta verlo en navegador.
