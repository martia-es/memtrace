---
id: T-20261219-mcp-rate-limit
status: done
phase: Fase 1 (F13, acceso programático)
review: human
files:
  - api/src/app/api/mcp/route.ts
  - api/src/application/mcp-rate-limit.ts
  - api/tests/
  - docs/roadmap.md
  - docs/backlog.md
  - docs/adrs/identity/adr-110-personal-access-tokens-and-mcp-server.md
  - docs-site/platform/mcp.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: ba2d766e1011
sessions: 81e9de8b-3092-4f74-b229-a8b75bfe3548
accepted_by: Marta
accepted_on: 2026-12-19
---
# Límite de uso en /api/mcp y recorte del alcance de F13

## Request
Sobre lo que queda de F13: «1. No voy a dejar operaciones de escritura. 2. Ok [límite de uso]. 3. ¿por qué? mejor con token de momento, solo son operaciones de lectura».

## Clarifications
- Q: ¿Se hace la fase 2 de F13, escritura con confirmación humana? | A: «No voy a dejar operaciones de escritura» | by: Marta
- Q: ¿Límite de uso en `/api/mcp`? | A: «Ok» | by: Marta
- Q: ¿OAuth para clientes MCP? | A: «mejor con token de momento, solo son operaciones de lectura» | by: Marta
- Q: Valor del límite, clave y comportamiento | A: decidido por Claude por el mandato de autonomía de Marta («sé autónomo, solo dime en lo que realmente me necesites»); queda en Assumptions | by: Marta

## Target shape
Código: `/api/mcp` cuenta cada petición por token con el `RateLimiter` que ya existe (ADR-092) y, al pasar el límite, responde `429` con `Retry-After`, como el gateway de ingesta:

```
POST /api/mcp  (token válido)      → 200 (cuenta 1)
… 121.ª petición en el mismo minuto → 429 Too Many Requests, Retry-After: <segundos>
token inválido                      → 401 (sin cambios)
```

Límite por defecto 120 peticiones/minuto por token, configurable con `MCP_RATE_LIMIT_PER_MINUTE`. Vive en memoria de cada réplica, igual que el de ingesta.

Documentación: en `docs/roadmap.md` y `docs/backlog.md` (F13) la fase 2 (escritura) y el OAuth quedan **descartados por ahora**, con la razón; la fase 3 (asistente en el dashboard) sigue como idea sin fecha. El ADR-110 recoge el límite y el alcance «solo lectura». `docs-site/platform/mcp.md` explica el 429 y cómo subir el límite.

## Decisions
- Reutilizar `RateLimiter` en vez de otro mecanismo: ya está probado y es el patrón del repo (supuesto).
- Contar por token y no por IP ni por usuario: un token filtrado o en bucle no afecta a los demás tokens de la misma persona (supuesto).
- Escritura y OAuth se descartan por ahora, según Marta; no se borran del todo, quedan anotados como descartados con motivo.

## Acceptance criteria
- [x] La petición 121 del mismo token en un minuto recibe 429 con `Retry-After`; otro token no se ve afectado | evidence: `tests/application/mcp-rate-limit.test.ts` (3 pruebas en verde: límite con Retry-After de 40 s, reapertura al minuto, tokens independientes); el 429 de la ruta usa ese mismo límite
- [x] Un token inválido sigue recibiendo 401 y no gasta el límite de nadie | evidence: en `route.ts` el 401 se responde antes de llamar a `checkRate`
- [x] `npm run typecheck` y `npm test` en `api/` pasan, con pruebas del límite | evidence: typecheck sin errores; «132 passed | 32 skipped», «1480 passed | 272 skipped»
- [x] Roadmap, backlog, ADR-110 y `docs-site/platform/mcp.md` reflejan el límite y el alcance de solo lectura; `python3 scripts/check-md-links.py` pasa | evidence: «OK: 281 Markdown files, no broken relative links»

## Assumptions
- [x] 120 peticiones por minuto por token (un asistente que encadena herramientas hace decenas por minuto, un bucle descontrolado cientos) | confirmed: Marta 2026-12-19
- [x] El límite vive en memoria de cada réplica: con N réplicas el efectivo es N veces mayor (igual que en ingesta) | confirmed: Marta 2026-12-19
- [x] No hace falta un ADR nuevo: se amplía el ADR-110 | confirmed: Marta 2026-12-19

## Next step
Marta aprueba con `/approve T-20261219-mcp-rate-limit` (revisión humana: toca seguridad de la API).

## History
- 2026-12-19: creada.
