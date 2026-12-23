---
id: T-20261223-api-rate-limits
status: done
phase: Phase 1.96 (security, ADR-087 P1)
review: human
files:
  - api/src/
  - api/tests/
  - k8s/50-api.yaml
  - deploy/helm/memtrace/
  - docs-site/platform/api.md
  - docs-site/platform/operations.md
  - docs/adrs/cybersecurity/adr-092-security-headers-and-ingest-rate-limits.md
  - docs/adrs/README.md
  - docs/security-pending.md
  - docs/roadmap.md
sessions: 5f58af32-d389-475e-84d9-6d82d23b5b3a
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 8d89d09714ae
accepted_by: Marta
accepted_on: 2026-12-23
---
# Límites de uso en la API de consulta

## Request
"2. Hazlo", sobre el punto 2 del bloque 1 de seguridad: límite por usuario y por organización en toda la API, más estricto en exportar y chat, con contador compartido en Redis y respuesta 429.

## Clarifications
- Q: ¿Qué topes por minuto por defecto? | A: Holgados: persona o API key 600, organización 3000, exportar y chat 20 por persona | by: Marta
- Q: Si Redis no responde, ¿qué hace la API? | A: Contar en memoria (por réplica) | by: Marta
- Q: ¿Limitamos por IP las rutas sin sesión? | A: Sí | by: Marta
- Q: ¿Cómo se cambian los topes? | A: Variables, iguales para todas las organizaciones, sin pantalla | by: Marta

## Target shape
Al pasarse de un tope, cualquier ruta responde:

    HTTP/1.1 429 Too Many Requests
    Retry-After: 37
    Content-Type: application/problem+json
    {"title": "Too Many Requests", "status": 429, "detail": "Rate limit exceeded. Retry in 37 s"}

| Quién cuenta | Variable | Por minuto |
|---|---|---|
| Persona (sesión) o API key | `API_RATE_LIMIT_PER_MINUTE` | 600 |
| Organización (suma de su gente y sus claves) | `API_ORG_RATE_LIMIT_PER_MINUTE` | 3000 |
| Exportar, chat con el agente y playground, por persona | `API_EXPENSIVE_RATE_LIMIT_PER_MINUTE` | 20 |
| Rutas sin sesión (auth, demo, SCIM, webhooks), por IP | `API_ANONYMOUS_RATE_LIMIT_PER_MINUTE` | 60 |

Sin límite: `/api/v1/health` y `/health/ready`. `/api/mcp` mantiene su tope de 120 por token. La ingesta no cambia.

Código: un puerto de contador en `application/`, un adaptador Redis y el de memoria como respaldo; la comprobación va en los puntos comunes de autenticación (`auth-context.ts`), no ruta por ruta.

## Decisions
- Topes, comportamiento sin Redis, límite por IP y variables: clarificaciones 1 a 4.
- Se amplía el ADR-092.

## Acceptance criteria
- [x] Superar cada uno de los cuatro topes devuelve 429 con `Retry-After` | evidence: `tests/http/api-rate-limit.test.ts`, un caso por tope más API key
- [x] Dos réplicas comparten el contador a través de Redis | evidence: dos contenedores de la imagen y un Redis, tope 10, peticiones alternadas: 10 pasan y 4 responden 429
- [x] Con Redis parado la API sigue respondiendo y limita en memoria | evidence: con el Redis desechable parado, 429 a partir de la 11.ª en una réplica y la otra responde
- [x] Un test falla si una ruta de la API queda sin límite y no está en la lista de excepciones | evidence: "every API route is rate limited"; solo exentas las dos de health
- [x] El dashboard se usa con normalidad en kind sin ningún 429 | evidence: Marta lo validó el 2026-12-23 ("Del 1 todo ok")
- [x] `npm run typecheck`, `npm test`, `check-helm-parity.py` y `check-md-links.py` pasan | evidence: 1517 tests pasan (278 omitidos, los de integración), el resto OK
- [x] Documentación (api, operations, ADR-092, security-pending, roadmap) actualizada | evidence: diff de la rama

## Assumptions
- [x] En API key, SCIM, webhooks y token MCP el tope por IP cuenta solo las credenciales rechazadas, para no frenar a un CI o a un proveedor de identidad | confirmed: Marta 2026-12-23
- [x] En el login (Auth.js) cuentan los POST y la vuelta del proveedor, no la consulta de sesión | confirmed: Marta 2026-12-23
- [x] El tope anónimo es 60 por minuto y también cubre el catálogo público de precios | confirmed: Marta 2026-12-23
- [x] La IP sale de `X-Forwarded-For`: un proxy de confianza en local y dos en Helm con Ingress | confirmed: Marta 2026-12-23
- [x] Las rutas MCP no suman al tope por persona (ya tienen el suyo por token), sí al de la organización | confirmed: Marta 2026-12-23
- [x] Las primeras peticiones tras arrancar, antes de conectar con Redis, se cuentan en memoria y dejan un aviso en el log | confirmed: Marta 2026-12-23

## Next step
Fusionada a main con el ok de Marta. Falta `/confirm` y `/accept`.

## History
- 2026-12-23: definición.
- 2026-12-23: construida y probada; falta la comprobación en el navegador.
- 2026-12-23: validada por Marta; pasa a verificación.
