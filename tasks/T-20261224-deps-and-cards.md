---
id: T-20261224-deps-and-cards
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/assistants/AssistantConnections.vue
  - dashboard/package.json
  - dashboard/package-lock.json
  - api/package.json
  - api/package-lock.json
  - sdk/typescript/package.json
  - sdk/typescript/package-lock.json
  - docs/backlog.md
  - sdk/typescript/src/adapters/inbound/langchain/callback.ts
approved_by: Marta
approved_on: 2026-12-24
fingerprint: e4c52ecbd739
sessions: d4bb6900-d825-41b0-ad2c-9473919940f3
accepted_by: Marta
accepted_on: 2026-12-24
---
# Arreglar tarjetas solapadas y dependencias vulnerables

## Request
«Arregla todo», sobre los pendientes: textos solapados en Conexiones y vulnerabilidades de dependencias.

## Clarifications
- Q: Las alertas de GitHub son de orjson y no hay versión corregida, ¿qué hacemos? | A: Esperar | by: Marta
- Q: ¿Incluyo subir jsdom (solo pruebas) de 26 a 29? | A: Todo, jsdom incluido | by: Marta

## Target shape
- Las tarjetas «Buscar herramientas» y «Declarar conexión» parten el texto en líneas, sin solaparse.
- `npm audit` sin avisos en `dashboard/`, `api/` y `sdk/typescript/`.
- `docs/backlog.md` recoge las 4 alertas de orjson pendientes de parche.

## Decisions
- orjson se apunta y se espera (aclaración 1). jsdom sube a 29 (aclaración 2).
- El build del SDK de TypeScript falla en `main` por un `await` de nivel superior en `callback.ts` (ec3cf876). Se cambia por `void instrumentMcpAdapters()`: el parche se aplica en cuanto carga el módulo opcional, antes de que las herramientas MCP terminen de conectarse.

## Acceptance criteria
- [x] En el navegador, los textos de las dos tarjetas quedan dentro de su tarjeta | evidence: Chrome sin ventana, CSS compilado y marcado de las tarjetas en una página de prueba: ancho del contenido igual al de la tarjeta (378/378), `white-space: normal`. No visto en la página real
- [x] `npm audit` da 0 vulnerabilidades en los tres proyectos, con typecheck, tests y build en verde | evidence: 0 en los tres; dashboard 1221 tests, api 1537 (281 omitidos), SDK 145 (1 omitido). Los tests del SDK en este Mac necesitan `npm i --no-save @rolldown/binding-darwin-arm64` porque su lockfile no lo incluye (ya pasaba en main)
- [x] `docs/backlog.md` explica las alertas de orjson | evidence: fila M21
- [x] `npm run build` del SDK de TypeScript termina bien y los tools de un servidor MCP siguen llevando su nombre | evidence: build correcto; paquete instalado con `npm pack` y un servidor MCP real por stdio: ESM y CommonJS devuelven `air-quality-mcp`

## Assumptions
- [x] Además de `void instrumentMcpAdapters()`, `callback.ts` parchea la copia CommonJS de `@langchain/mcp-adapters` con `require`: sin eso, las apps CommonJS no nombraban el servidor MCP. | confirmed: Marta 2026-12-24

## Next step
Aprobar y aplicar.

## History
