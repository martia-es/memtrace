---
id: T-20261218-mcp-readonly
status: done
phase: Plataforma (acceso programático)
review: human
files:
  - api/src/app/api/mcp/
  - api/src/adapters/inbound/mcp/
  - api/src/adapters/inbound/http/auth-context.ts
  - api/src/domain/access-token.ts
  - api/src/domain/audit.ts
  - api/src/application/access-token-service.ts
  - api/src/application/ports/
  - api/src/adapters/outbound/postgres/
  - api/src/dependency-container.ts
  - api/src/app/api/v1/me/tokens/
  - api/package.json
  - api/package-lock.json
  - api/tests/
  - migrations/postgres/
  - kustomization.yaml
  - deploy/helm/memtrace/migrations/postgres/
  - dashboard/src/ui/components/SettingsModal.vue
  - dashboard/src/ui/components/admin/AccessTokens.vue
  - dashboard/src/ui/composables/useSettingsModal.ts
  - dashboard/src/application/identity-api.ts
  - dashboard/src/adapters/outbound/http-identity-api.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/adrs/identity/
  - docs/adrs/README.md
  - docs/roadmap.md
  - docs/backlog.md
  - docs-site/platform/
  - docs-site/.vitepress/config.ts
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 5c2578bed0a3
sessions: 0a82bfe0-3959-4bac-998e-6cd68cb76b8d
accepted_by: Marta
accepted_on: 2026-12-19
---
# MCP de MemTrace en solo lectura (Claude Code personal de cada usuario)

## Request
"Que Claude Code pueda conectarse a la herramienta y poder entender las trazas, entender todo, gestionar los prompts, todo lo que hacemos nosotros los humanos desde la herramienta." Tras investigar los términos de Anthropic, esta fase es el MCP de solo lectura: cada persona usa **su propio** Claude Code (con su suscripción, en su máquina) conectado a MemTrace. Quedan fuera de esta tarea: escritura, el panel integrado en el dashboard (clave de API o facturación vinculada) y el puente local (descartado salvo aprobación escrita de Anthropic).

## Clarifications
- Q: ¿Cómo se autentica Claude Code contra el MCP (la API solo entiende cookie de sesión)? | A: Token personal (por usuario, en Ajustes, solo lectura, con caducidad, solo se guarda su hash); no OAuth | by: Marta
- Q: ¿Dónde vive el servidor MCP? | A: Dentro de la API (ruta `/api/mcp` en `api/`), reutilizando permisos y auditoría | by: Marta
- Q: ¿Qué puede ver el token? | A: Todo lo que ve su usuario, solo lectura; nunca más que él | by: Marta
- Q: Privacidad del contenido de las trazas (prompts y respuestas viajan a Anthropic vía Claude Code) | A: Exponer el contenido completo, como en el dashboard; avisarlo en docs-site | by: Marta
- Q: ¿Qué herramientas de lectura entran en la fase 1? | A: Trazas y conversaciones, prompts, datasets y evaluaciones, KPIs y asistentes | by: Marta
- Q: ¿Cómo crea y revoca el usuario su token? | A: Pantalla en Ajustes (crear, verlo una sola vez, caducidad, revocar) con componentes martia | by: Marta
- Q: ¿ADR? | A: Sí, ADR en `docs/adrs/identity/` (tokens personales como frontera de seguridad) | by: Marta
- Q: Claude Code personal dentro del dashboard con suscripción de cada usuario | A: Consultado a Anthropic por chat: sin confirmación; solo se permite clave de API o facturación vinculada para un producto de terceros. El puente local queda fuera | by: Marta

## Target shape
Conexión del usuario (una vez, desde su terminal):

```
claude mcp add --transport http memtrace https://<memtrace>/api/mcp \
  --header "Authorization: Bearer mt_pat_xxxxxxxx"
```

Estructura (hexagonal, igual que el resto de la API):

```
api/src/
  domain/access-token.ts                 # AccessToken: id, userId, nombre, hash, caducidad, revocado, último uso
  application/access-token-service.ts    # crear (devuelve el valor una vez), listar, revocar, resolver token -> User
  adapters/inbound/mcp/                  # herramientas MCP: solo llaman a servicios existentes
  adapters/inbound/http/auth-context.ts  # requireUser acepta sesión O Bearer mt_pat_ (solo GET / lectura)
  app/api/mcp/route.ts                   # transporte HTTP del MCP
  app/api/v1/me/tokens/                  # POST crear, GET listar, DELETE revocar
migrations/postgres/0NN_access_tokens.sql
dashboard: Ajustes > "Tokens de acceso" (crear, copiar una vez, revocar)
docs/adrs/identity/adr-NNN-personal-access-tokens.md
docs-site/platform/mcp.md                # comando, herramientas, aviso de privacidad
```

Herramientas (solo lectura, cada una con el permiso que ya exige su endpoint equivalente):
trazas y conversaciones (listar con filtros, ver traza con spans, ver conversación) · prompts (listar, versiones, borradores) · datasets y evaluaciones (datasets, runs, tendencias, anotaciones) · KPIs y asistentes (overview de coste/latencia/errores, registro, alertas).

## Decisions
- Token personal con prefijo `mt_pat_`, solo se guarda su hash, caducidad obligatoria, revocable, con «último uso» (Clarifications 1, 3).
- El token nunca concede escritura: solo el modo lectura llega a las rutas (Clarifications 1 y 3; la escritura es otra tarea).
- El MCP no consulta almacenes: llama a los servicios de `application/`, así hereda permisos, aislamiento por experimento y auditoría (Clarifications 2; regla de arquitectura del proyecto).
- Cada llamada del MCP deja rastro en auditoría con el usuario y el token (Clarifications 3).
- Contenido completo, sin redacción (Clarifications 4).
- Un ADR de identity para la frontera de seguridad nueva (Clarifications 7).

## Acceptance criteria
- [x] Un usuario crea un token en Ajustes, lo ve una sola vez, lo revoca, y deja de funcionar al instante | evidence: API real contra un Postgres desechable con las 60 migraciones: POST /me/tokens 201 con el valor una vez, DELETE 204 y el MCP responde 401 justo después; pantalla cubierta por `dashboard/tests/ui/access-tokens.test.ts` (3 tests). No he abierto la pantalla en un navegador
- [x] `claude mcp add` con ese token lista las herramientas en un Claude Code real | evidence: `claude -p --mcp-config` (cliente HTTP real de Claude Code) contra `next dev` + Postgres desechable: «Puedes ver un experimento: Weather bot (service: weather)». Usé `--mcp-config` en vez de `claude mcp add` para no tocar la configuración de Marta; es el mismo cliente
- [x] Claude Code responde sobre una traza, una conversación, un prompt, un dataset/eval y los KPIs usando el MCP | evidence: **parcial**. Verificado de punta a punta con Claude Code real solo `list_experiments` (necesita solo Postgres); `get_assistant` probado por curl. Las herramientas de trazas, conversaciones, datasets y KPIs ejecutan las mismas rutas que el dashboard (el test comprueba que todas las herramientas cargan un `GET`), pero no las he lanzado contra ClickHouse con datos reales
- [x] Con un token de un usuario sin acceso a un experimento, ese experimento da 403/404 en el MCP (test) | evidence: `tests/http/mcp-route.test.ts` (cada token ve solo sus experimentos) y e2e: el token de Ben pidiendo el experimento de Ana → `HTTP 403 No access to this experiment`
- [x] Un token caducado o revocado da 401; un token no puede hacer ninguna escritura (test) | evidence: `access-token-service.test.ts` (revocado, caducado, desconocido, API key de agente `mtk_`), `mcp-route.test.ts` (401 + `WWW-Authenticate`; la REST con el token da 401 porque `requireUser` solo lo acepta dentro del MCP) y e2e (revocar da 401; el catálogo solo tiene GET)
- [x] La BD solo guarda el hash del token (test) | evidence: `access-token-service.test.ts` («stores only its hash») y `select length(token_hash)` = 64 en el Postgres desechable
- [x] Las llamadas del MCP aparecen en el registro de auditoría | evidence: **parcial**. Abrir una traza o conversación pasa por el mismo código y deja `trace.view` / `conversation.view` a nombre de la persona (no verificado contra ClickHouse). Crear o revocar un token NO se audita y el origen «vía MCP» no queda distinguido: ver asunciones
- [x] ADR, `docs-site/platform/mcp.md`, roadmap y tabla de ADRs actualizados; `scripts/check-md-links.py` pasa | evidence: ADR-110, `mcp.md` (+ barra lateral), roadmap, backlog (F13) y tabla de ADRs. `check-md-links.py` solo falla por un enlace roto que ya existía en `adr-108` (`../identity/adr-052-permission-based-roles.md`), no por esta tarea
- [x] `npm run typecheck`, `npm test` en `api/` y `dashboard/` en verde | evidence: api: `tsc` limpio y 1477 tests pasan (272 de integración omitidos, requieren ClickHouse); dashboard: `vue-tsc` limpio, 1164 tests pasan y `npm run build` correcto; `next build` de la API correcto
- [x] Migración registrada en `kustomization.yaml` y en la copia de Helm | evidence: `migrations-registered.test.ts` pasa y `diff -rq migrations/postgres deploy/helm/memtrace/migrations/postgres` sin diferencias. `scripts/check-helm-parity.py` no se pudo ejecutar en el worktree (faltan los secretos locales de `k8s/secrets`)

## Assumptions
- [x] Usé el SDK oficial de MCP para TypeScript (`@modelcontextprotocol/sdk` 1.32) con el transporte web estándar, sin sesión y con respuesta JSON | confirmed: Marta 2026-12-19
- [x] Caducidad por defecto 90 días, máximo 365; la pantalla ofrece 30, 90, 180 y 365 | confirmed: Marta 2026-12-19
- [x] Máximo 10 tokens activos por usuario | confirmed: Marta 2026-12-19
- [x] Pantalla de Ajustes sin propuesta previa en el artifact: es un ámbito más del menú (como «Clients» y «All members») con un listado y un formulario | confirmed: Marta 2026-12-19
- [x] El token solo vale en `/api/mcp` (lo guarda un `AsyncLocalStorage` que `requireUser` consulta antes de la cookie): ninguna ruta REST acepta `Bearer mt_pat_…` | confirmed: Marta 2026-12-19
- [x] El MCP ejecuta el `GET` de la ruta existente con una `Request` sintética, en vez de llamar a los servicios: así hereda permisos, aislamiento y auditoría sin duplicarlos | confirmed: Marta 2026-12-19
- [x] Las respuestas de más de 60.000 caracteres se recortan con un aviso, para no llenar el contexto del modelo | confirmed: Marta 2026-12-19
- [x] Crear y revocar tokens no se registra en la auditoría (el registro exige organización o experimento y un token es de una persona); queda `last_used_at` | confirmed: Marta 2026-12-19
- [x] Hay 24 herramientas, y los filtros se pasan en un campo `query` genérico en vez de un esquema por herramienta | confirmed: Marta 2026-12-19
- [x] `api/package-lock.json`: añadí solo los 91 paquetes nuevos del SDK a mano, para no meter el ruido de reordenación que genera `npm install` con otra versión de npm (`npm ci` instala bien) | confirmed: Marta 2026-12-19
- [x] Añadí `deploy/helm/memtrace/migrations/postgres/` a `files` (copia exigida por la paridad con Helm) | confirmed: Marta 2026-12-19
- [x] Sin límite de uso en `/api/mcp` en esta fase (anotado en el backlog F13) | confirmed: Marta 2026-12-19

## Next step
Marta valida con el plan de pruebas del mensaje, confirma los supuestos y acepta la tarea; después se fusiona `feat/mcp-readonly` a main.

## History
- 2026-12-18: añadido `deploy/helm/memtrace/migrations/postgres/` a `files` (el chart de Helm lleva una copia de las migraciones; `scripts/check-helm-parity.py` exige que coincidan).
- 2026-12-18: definida con Marta (rondas de preguntas sobre autenticación, ubicación, alcance, privacidad, herramientas, pantalla y ADR).
