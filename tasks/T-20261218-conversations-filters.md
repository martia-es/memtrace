---
id: T-20261218-conversations-filters
status: in_progress
phase: Observability (Conversations UX)
review: human
files:
  - api/src/
  - dashboard/src/
  - docs/ui-conventions.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 90f3375a8b5e
sessions: 8d4a51b2-43d6-48d2-9164-6231a967033b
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
- [ ] Añadir/quitar filtros campo·operador·valor y la lista se filtra en la API
- [ ] Búsqueda con ámbito Any/Input/Output/Error
- [ ] Ordenar por columna y mostrar/ocultar columnas (se recuerda)
- [ ] Tests API y dashboard, docs actualizadas

## Assumptions
- [ ] Los filtros existentes (harness, versión, prompt, errores) pasan al constructor
- [ ] Columnas en localStorage, sin tocar Postgres

## Next step
API hecha y probada (commit `feat(api)`): parámetros `filters=campo:op:valor,...`, `sort`, `order`, `searchIn`; cursor con `sortValue`. Falta el dashboard: constructor de filtros, selector de ámbito de búsqueda, menú de columnas, cabeceras ordenables, `useFilters`, i18n, tests, y docs (`docs/ui-conventions.md`, `docs-site/`). Vistas guardadas, a backlog.

## History
