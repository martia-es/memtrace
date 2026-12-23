---
id: T-20261223-connection-drift-capture
status: done
phase: Fase 1.75 · Registro de asistentes (ADR-053)
review: human
files:
  - sdk/python/memtrace/
  - sdk/python/tests/
  - sdk/python/pyproject.toml
  - sdk/python/CHANGELOG.md
  - sdk/typescript/src/
  - sdk/typescript/tests/
  - sdk/typescript/package.json
  - sdk/typescript/package-lock.json
  - sdk/typescript/CHANGELOG.md
  - sdk/conformance/
  - api/src/domain/
  - api/src/application/
  - api/src/adapters/outbound/clickhouse/
  - api/src/adapters/outbound/postgres/postgres-assistant-registry-repository.ts
  - api/tests/
  - docs/adrs/governance/adr-053-assistant-registry-data-model.md
  - docs/adrs/README.md
  - docs/roadmap.md
  - docs/backlog.md
  - docs-site/library/
  - docs-site/platform/assistants.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: ac28ccb2dfdd
sessions: d4bb6900-d825-41b0-ad2c-9473919940f3
accepted_by: Marta
accepted_on: 2026-12-23
---
# Drift de conexiones, tanda 1: marcar y registrar servidores MCP y agentes remotos

## Request
«Vamos a hacer todas las tareas» del épico 1 (A1–A5) de `memtrace-roadmap-huecos-2026-12-23.md`: drift de conexiones MCP y
agentes remotos. Marta pide entregarlo en dos tandas; esta es la primera (A1, A2, A3). La segunda (A4 alerta, A5 demo) tendrá
su propia tarea, con propuesta visual antes de construir.

## Clarifications
- Q: La marca del servidor MCP es manual en LangChain/LangGraph; ¿en qué SDKs la automatizamos? | A: Python y TypeScript (Recomendado) | by: Marta
- Q: ¿Qué llamadas a otros agentes detectamos? | A: También A2A automático | by: Marta
- Q: ¿En qué SDKs se detecta A2A? | A: Python y TypeScript (Recomendado) | by: Marta
- Q: ¿Cómo se enlaza un agente remoto con uno del catálogo? | A: A mano al aprobar (Recomendado) | by: Marta
- Q: ¿Cómo quieres enterarte de una conexión sin aprobar? (tanda 2) | A: Siempre en la app, email opcional (Recomendado) | by: Marta
- Q: ¿La alerta avisa de las conexiones ya pendientes? (tanda 2) | A: Sí, también (Recomendado) | by: Marta
- Q: ¿Qué usamos para la demo? (tanda 2) | A: Weather assistant (Recomendado) | by: Marta
- Q: ¿Cómo quieres validar el épico? | A: En dos tandas (Recomendado) | by: Marta

## Target shape
```
LangChain/LangGraph (Py y TS) + MCP adapters  -> span tool: memtrace.mcp_server="weather-mcp"   (sin código del usuario)
Sub-agente en el mismo proceso                -> memtrace.peer_agent="billing-agent"            (sin código del usuario)
Cliente A2A (Py y TS)                         -> memtrace.peer_agent="<nombre de la agent card>" (sin código del usuario)
Otra llamada remota (HTTP propio)             -> attributes={"memtrace.peer_agent": "..."}      (una línea)

Ficha del agente › Connections
  mcp_server  weather-mcp     pending  12 llamadas · 1 error · visto del 21 al 23
  agent       billing-agent   pending   3 llamadas · 0 errores   -> al aprobar, se puede enlazar a un agente del catálogo
```

## Decisions
- Se amplía el ADR-053 (no uno nuevo): atributos, identidad del agente remoto, qué es drift. Regla de CLAUDE.md.
- Drift = visto y `pending` (ya definido en ADR-053). Declarado y nunca visto no es drift.
- Primera y última vez visto salen de la hora de los spans, no de la hora de la sincronización.
- Sin migración: `assistant_connections` ya admite `kind: agent` y `peer_experiment_id`.
- Nunca se sellan URLs ni credenciales: solo nombres.

## Acceptance criteria
- [x] ADR-053 ampliado con las decisiones; roadmap y backlog R3 al día | evidence: ADR-053 §9; `python3 scripts/check-md-links.py` OK (291 ficheros)
- [x] LangChain/LangGraph en Python y TypeScript sellan `memtrace.mcp_server` sin código del usuario | evidence: servidor MCP real por stdio con `MultiServerMCPClient`: Py `('forecast','weather-mcp')`, TS `['weather-mcp_forecast','weather-mcp']`
- [x] Ambos SDKs sellan `memtrace.peer_agent` en sub-agentes en proceso y en llamadas A2A | evidence: `tests/test_connections.py` y `tests/connections.test.ts`; sub-agente real con `create_agent` (Py) y Pydantic AI; A2A comprobado con un cliente de prueba y que la librería real queda instrumentada (no contra un agente A2A real)
- [x] Los escenarios de conformidad cubren tool MCP, tool local y llamada a otro agente | evidence: `sdk/conformance/tracing/connections.json`, pasa en Python (425 tests) y TypeScript (145)
- [x] La sincronización registra agentes remotos como `pending`, con llamadas, errores y fechas reales de los spans | evidence: `npm test` en api (1520 pasan) e integración sobre ClickHouse y Postgres desechables (32 pasan)
- [x] Un test demuestra que las conexiones de un experimento no se ven desde otro | evidence: `tenant-isolation.test.ts` «connection spans … stay in their tenant»
- [x] docs-site explica qué es automático y qué requiere una línea | evidence: `docs-site/library/tracing.md` y `docs-site/platform/assistants.md`

## Assumptions
- [x] Dos servidores MCP con una tool del mismo nombre siguen compartiendo una fila (como ya acepta el ADR-053) | confirmed: Marta 2026-12-23
- [x] Los sub-agentes no se detectan con solo la auto-instrumentación de LangChain (sí con el callback handler); queda documentado | confirmed: Marta 2026-12-23
- [x] En LangChain.js la marca MCP solo cubre `MultiServerMCPClient`, no `loadMcpTools`, y engancha un método interno de esa librería (`_loadToolsForServer`): una versión nueva podría dejar de marcar sin dar error | confirmed: Marta 2026-12-23
- [x] Cada mensaje A2A crea su propio span `a2a: <nombre>` | confirmed: Marta 2026-12-23
- [x] Si falta la librería MCP o A2A del usuario, el SDK no hace nada ni falla (dependencias opcionales) | confirmed: Marta 2026-12-23

## Next step
Marta valida la rama `feat/connection-drift` (subida), `/confirm` y `/accept`; después, fusión a main y tanda 2 (alerta y demo). Coordinar con `feat/gitlab-deploy` (toca `api/src/domain/assistant-registry.ts`).

## History
- 2026-12-23: definida.
