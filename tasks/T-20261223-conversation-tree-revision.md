---
id: T-20261223-conversation-tree-revision
status: done
phase: Dashboard UX
files:
  - api/src/adapters/outbound/clickhouse/clickhouse-trace-repository.ts
  - api/tests/integration/clickhouse.test.ts
approved_by: Marta
approved_on: 2026-12-23
fingerprint: bbb17dd5724b
sessions: b5322ff1-c970-4444-8c93-e4fa3c0f48fc
accepted_by: Marta
accepted_on: 2026-12-23
---
# El panel de conversación no muestra el commit

## Request
"¿donde puedo ver a que version del codigo corresponde?" / "y por qué esa no lo trae?" (Marta).

## Clarifications
- Q: Es un bug: el árbol de la conversación no lee `Revision`. ¿Lo hago en un worktree y te paso el plan de pruebas? | A: "hazlo" | by: Marta

## Target shape
La cabecera del panel de una conversación muestra `Commit 4e0cb84` (hoy no sale nada), igual que al abrir una traza suelta.

## Decisions
- `getTraceSpansForTraces` selecciona `Revision` y lo devuelve en cada span, como `getTraceSpans` (aclaración 1).
- Sin cambios en el contrato ni en la UI: el campo `revision` ya existe.

## Acceptance criteria
- [x] Un test de integración falla sin el arreglo: el árbol de una conversación devuelve `revision` | evidence: sin arreglo `expected null to be aaaa…`; con arreglo `clickhouse.test.ts` 34/34 en un ClickHouse desechable
- [x] `npm run typecheck` y `npm test` en `api/` pasan | evidence: typecheck limpio; `npm test` 1532 pasan, 280 omitidos
- [x] La conversación `6454df4f…` muestra el commit en el panel | evidence: Marta lo probó: "todo ok"

## Assumptions
- none

## Next step
Marta redespliega la API desde la rama, comprueba el panel (tercer criterio) y da el ok para fusionar.

## History
- 2026-12-23: definida
