---
id: T-20261223-experiment-switch
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/experiment-switch.ts
  - dashboard/tests/ui/experiment-switch.test.ts
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 4ad74142b46b
sessions: 0289a7d9-7a45-4d12-96f0-09a40475ab66
accepted_by: Marta
accepted_on: 2026-12-23
---
# Al cambiar de experimento, quedarse en la misma página

## Request
"ahora mismo cuando estoy en una pagina y cambio de experimento, siempre me vuelve a overview, quiero que
se mantenga la pagina en la que estaba pero con el nuevo experimento"

## Clarifications
- Q: Desde el detalle de un prompt, dataset, run, informe o cola de revisión, ¿a dónde voy? | A: A su lista | by: Marta
- Q: En las páginas que no dependen de un experimento (Assistants, Model pricing), ¿qué hago? | A: Quedarme ahí | by: Marta

## Target shape
| Estás en | Al cambiar de experimento vas a |
|---|---|
| Conversations, Sandboxes, Overview, Patterns, Reports, Data catalog, Security, Alerts, Review, Prompts, Datasets, Runs, Quality trends | la misma página |
| un prompt / un dataset / un informe / una cola | Prompts / Datasets / Reports / Review |
| un run de un dataset | Runs |
| comparar runs | Quality trends |
| Assistants, detalle de asistente, Model pricing | la misma página (solo cambia el experimento del menú) |

## Decisions
- Destinos según las respuestas de Marta. La lógica va en una función pura (`experiment-switch.ts`) para probarla.
- Solo dashboard: no cambian la API ni los contratos.

## Acceptance criteria
- [x] Cada fila de la tabla se cumple (test unitario y prueba en el navegador) | evidence: `tests/ui/experiment-switch.test.ts` pasa; navegador: Claude no pudo (Chrome sin conectar), Marta dio el ok a fusionar tras el plan de pruebas
- [x] El rango de fechas se conserva | evidence: mismo test (`query` en cada destino)
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: ejecutados; 135 ficheros y 1206 tests en verde, build correcto

## Assumptions
- [x] Como hasta ahora, solo se conserva el rango; servicio, filtros y paneles abiertos se descartan. | confirmed: Marta 2026-12-23
- [x] Si en el nuevo experimento no tienes permiso para ver Security, vas a Overview. | confirmed: Marta 2026-12-23
- [x] No se toca docs-site/. | confirmed: Marta 2026-12-23

## Next step
Implementado; typecheck, 1206 tests y build pasan. Falta la prueba en navegador (Chrome no conectado): Marta la hace en http://localhost:5174 y después se fusiona. `MainLayout.vue` también lo toca T-20261223-sidebar-redesign: quien fusione segundo resuelve el conflicto.

## History
