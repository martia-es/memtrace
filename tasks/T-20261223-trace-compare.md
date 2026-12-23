---
id: T-20261223-trace-compare
status: done
phase: backlog
review: human
files:
  - dashboard/src/domain/trace-compare.ts
  - dashboard/src/ui/components/TraceCompareDrawer.vue
  - dashboard/src/ui/components/BulkSelectionBar.vue
  - dashboard/src/ui/components/SpanTree.vue
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/tests/
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - docs-site/platform/dashboard.md
  - docs/ui-conventions.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: c4281c25f549
sessions: 73aa96f8-7b21-42d6-a662-a7cb749d44ed
accepted_by: Marta
accepted_on: 2026-12-23
---
# Comparar dos trazas lado a lado (M2)

## Request
Marta aceptó («Sii») definir la tarea de programar la propuesta https://claude.ai/artifact/ExwTdYxCrbWBLkh6ci747K, después de pedir que fuera fiel a la pantalla actual.

## Clarifications
- Q: ¿Dónde va el botón Compare? | A: Solo en Traces (Recommended) | by: Marta
- Q: ¿Qué diferencias se marcan automáticamente? | A: Cifras y pasos (Recommended) | by: Marta
- Q: ¿Qué hacen los usuarios business, que no ven la parte técnica? | A: No ven Compare | by: Marta
- Q: ¿Quieres poder copiar el enlace de una comparación? | A: Sí (Recommended) | by: Marta

## Target shape
Como la propuesta del artifact:
- Listado en modo Traces: al marcar exactamente 2 filas, la barra de selección muestra «Compare».
- Se abre un panel a todo lo ancho con dos columnas, A y B. Cada una: latencia, tokens, coste, spans, árbol de pasos, Input y Output del paso elegido, y botones Annotate y Add to dataset.
- En B, el porcentaje de diferencia respecto a A (rojo si sube latencia, tokens o coste) y «Only in B» / «Only in A» en los pasos sin pareja.
- Arriba: Swap A / B, detalle Full / Summary y cerrar.
- URL: `?compare=<traceIdA>,<traceIdB>`; al recargar o compartir se abre igual.
- Sin permiso `trace:read_technical` no hay botón, y la URL no abre el panel.

## Decisions
- Solo dashboard: usa `getTrace` dos veces; sin cambios de API.
- Se reutilizan SpanTree, SpanInspector, SegmentedControl, Button y Card.

## Acceptance criteria
- [x] «Compare» aparece solo en modo Traces, con exactamente 2 trazas marcadas y permiso técnico | evidence: tests/ui/trace-compare.test.ts (1 marcada: sin botón; 2: botón; business: sin panel); modo Conversations por `!grouped` en ConversationsPage.vue
- [x] El panel muestra A y B con cifras, árbol, Input y Output | evidence: tests/ui/trace-compare.test.ts monta `compare-A` y `compare-B`; SpanTree y SpanInspector reutilizados. Sin revisar a ojo en navegador
- [x] Las diferencias de cifras y los pasos sin pareja se marcan | evidence: mismo test («+81%» y «Only in B»); tests/domain/trace-compare.test.ts
- [x] El enlace `?compare=` reabre la comparación | evidence: test «reopens from a shared link»
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: typecheck sin errores, 133 ficheros y 1183 tests OK, build OK
- [x] docs-site explica cómo comparar y el backlog marca M2 como hecho | evidence: `git diff` de docs-site/platform/dashboard.md y docs/backlog.md; check-md-links OK

## Assumptions
- [x] Dos pasos son pareja si tienen el mismo tipo y nombre, emparejados por orden de aparición | confirmed: Marta 2026-12-23
- [x] A es la traza más antigua al abrir | confirmed: Marta 2026-12-23
- [x] Por debajo de 900 px las dos columnas se apilan | confirmed: Marta 2026-12-23
- [x] Los spans muestran la diferencia en número (+1), no en porcentaje, y sin color | confirmed: Marta 2026-12-23
- [x] Con 2 trazas marcadas, «Compare» es el botón principal y «Add to dataset» pasa a secundario | confirmed: Marta 2026-12-23
- [x] El detalle Full / Summary no se guarda en la URL | confirmed: Marta 2026-12-23

## Next step
Marta prueba la comparación en el navegador; después `/confirm`, `/accept` y fusión a main.

## History
