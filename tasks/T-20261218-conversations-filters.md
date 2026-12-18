---
id: T-20261218-conversations-filters
status: done
phase: Observability (Conversations UX)
review: human
files:
  - api/src/
  - dashboard/src/
  - docs/ui-conventions.md
  - docs-site/
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 90f3375a8b5e
sessions: 8d4a51b2-43d6-48d2-9164-6231a967033b
accepted_by: Marta
accepted_on: 2026-12-18
---
# Conversations: constructor de filtros, columnas y orden (estilo LangSmith)

## Request
"esta tabla necesito que sea más rica. Necesito poder filtrar como hacen en LangSmith" (captura de LangSmith: buscador con selector «in root run», filtros por campo, columnas, orden).

## Clarifications
- Q: ¿Qué tipo de filtro? | A: Constructor de filtros (filas campo · operador · valor, AND) | by: Marta
- Q: ¿Qué extras en la primera entrega? | A: Columnas configurables, ordenar por columna, buscar en input/output vs. solo input. Vistas guardadas fuera | by: Marta
- Q: ¿Dónde filtra? | A: En la API (ClickHouse), no en el dashboard | by: Marta

## Target shape
Barra: [+ Filter] [buscador con selector Any/Input/Output/Error] [Columns] y chips de filtros activos («Latency > 5 s ✕»). Cabeceras clicables para ordenar. Campos: status, latency, tokens, cost, prompt, harness, revision, turns. Operadores según tipo (=, ≠, >, <, contiene). La API recibe filtros, orden y ámbito de búsqueda como parámetros; sin SQL libre. Estado en la URL; columnas en localStorage.

## Decisions
- Filtros en la API tras interfaces (domain/application/adapters), AND entre filtros.
- Vistas guardadas fuera de alcance (a backlog).

## Acceptance criteria
- [x] Añadir/quitar filtros campo·operador·valor y la lista se filtra en la API | evidence: `api` integration (5 tests, ClickHouse desechable) y `dashboard/tests/ui/conversation-filters.test.ts` (añadir y quitar chip, llamada con `filters=`)
- [x] Búsqueda con ámbito Any/Input/Output/Error | evidence: integration `limits the text search to the chosen scope` y test del selector `search-scope`
- [x] Ordenar por columna y mostrar/ocultar columnas (se recuerda) | evidence: integration de orden y cursor; tests de cabecera (`aria-sort`, invertir) y de Columns (`localStorage`)
- [x] Tests API y dashboard, docs actualizadas | evidence: `api npm test` 1440 ok, `dashboard npm test` 1159 ok, typecheck y build ok; docs-site (dashboard y api), ui-conventions y backlog M20

## Assumptions
- [x] Los filtros por cifras (latencia, tokens, coste, turnos, turnos fallidos) van en el constructor; harness, versión y prompt siguen con sus controles actuales en el panel Filters (no los moví al constructor) | confirmed: Marta 2026-12-18
- [x] El constructor, las columnas y el orden solo salen en modo Conversations; el modo Traces no cambia | confirmed: Marta 2026-12-18
- [x] Columnas en localStorage, sin tocar Postgres | confirmed: Marta 2026-12-18
- [x] Cursor de paginación con `sortValue` (keyset) para cualquier orden; con orden distinto de «reciente» o filtros por cifras la consulta agrega todos los spans de la conversación (más pesada que la habitual, que no cambia) | confirmed: Marta 2026-12-18
- [x] Filtros de la URL como `?mf=`, orden `?sort=&order=`, ámbito `?in=` | confirmed: Marta 2026-12-18

## Next step
Marta valida (plan de pruebas en el mensaje); luego `/confirm`, `/accept` y fusión a main. Vistas guardadas: backlog M20.

## History
