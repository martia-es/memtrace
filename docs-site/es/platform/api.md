# API de consulta

La única fuente de datos del dashboard. HTTP/JSON, versionada bajo `/api/v1`; dentro de una versión solo se hacen cambios aditivos. Los errores usan `application/problem+json` ([RFC 7807](https://www.rfc-editor.org/rfc/rfc7807)). Las peticiones necesitan una sesión iniciada y se autorizan por experimento.

## Límites de peticiones {#rate-limits}

| A quién se cuenta | Por minuto | Ajuste |
|---|---|---|
| Una persona con sesión, o una API key de agente | 600 | `API_RATE_LIMIT_PER_MINUTE` |
| Una organización (sus personas y keys juntas) | 3000 | `API_ORG_RATE_LIMIT_PER_MINUTE` |
| Exportación, chat del agente y playground, por persona | 20 | `API_EXPENSIVE_RATE_LIMIT_PER_MINUTE` |
| Rutas sin sesión (inicio de sesión, demo, precios públicos), por IP. Para SCIM, webhooks, API keys y tokens de acceso solo cuentan las credenciales rechazadas | 60 | `API_ANONYMOUS_RATE_LIMIT_PER_MINUTE` |

Superado un límite, la respuesta es `429 Too Many Requests` con `Retry-After` (segundos). Los health checks no tienen límite, `/api/mcp` tiene su propio límite por token de acceso, y la ingesta de traces tiene sus propios límites.

## Datos del experimento {#experiment-data}

Todo bajo `/api/v1/experiments/{experimentId}`. Cada lectura se limita a ese experimento: los ids que dos experimentos compartan por casualidad (un id de trace, un id de conversación, un nombre de servicio) nunca se mezclan, y un id de otro experimento responde `404`. Un parámetro de consulta `service` o `experimentId` se ignora.

| Endpoint | Descripción |
|---|---|
| `GET /traces` | Lista paginada de traces; cada elemento tiene `prompts: [{ name, version }]`, las versiones de prompts del registro que usó el trace. Parámetros: `from`, `to`, `status`, `hasErrors`, `minDurationMs`, `text`, `revision`, `promptName`, `promptVersion`, `limit`, `cursor`. Cada trace lleva `revision`, el commit del código que lo produjo (`null` si el agente no lo envía); `revision=` conserva los traces de ese commit, completo o un prefijo como el SHA corto de 7 caracteres; `promptName=` (y opcionalmente `promptVersion=`) conserva los traces en los que algún paso usó ese [prompt](/es/library/prompts) |
| `GET /traces/{traceId}` | Un trace con su árbol de spans |
| `GET /revisions` | Commits (versiones del código) vistos en los traces del experimento en el rango, los más recientes primero, con cuántos traces produjo cada uno: `{ items: [{ revision, traces, lastSeen }] }`. Alimenta el filtro de versión del dashboard |
| `GET /sandboxes` | Sandboxes que los harnesses notificaron en el rango, en páginas de 50: `{ total, counts: { all, running, stopped, no_signal }, harnesses, items: [{ id, harness, taskId, conversationId, firstSeen, lastSignal, lastEvent, state, commands, denied, network, image }] }`. `state` es `running`, `stopped` o `no_signal`, calculado a partir de la última señal. Opcionales: `harness`, `search` (en el id del sandbox o de la tarea), `state`, `denied=true` (solo con comandos rechazados), `sort` (`recent`, `commands` o `denied`), `page` y `limit`. `total` cuenta todas las coincidencias; `counts` ignora el filtro `state` |
| `GET /sandboxes/{id}` | Un sandbox con lo que se hizo en él (`activity`, como máximo 500 eventos, `truncated` cuando hay más). Lleva argumentos de comandos, así que necesita `trace:read_technical` |
| `POST /metrics/custom` | Calcula un [gráfico personalizado](/es/platform/dashboard#charts-in-a-report) sin guardarlo. Cuerpo: `{ from, to, chartType, stepTypes, metric, metricAttribute?, groupByAttribute?, filters?, service? }`. `metric` es `count`, `avg_duration`, `p50_duration`, `p95_duration`, `error_rate` o, sobre un detalle numérico, `sum_attribute`, `avg_attribute`, `min_attribute` o `max_attribute`. Las cuatro últimas **exigen** `metricAttribute` (el detalle que se mide) y las demás lo **rechazan** (`400`); solo cuentan los spans cuyo valor es un número finito. Los gráficos guardados (`/custom-metrics`) llevan la misma definición; los guardados antes de que existiera `metricAttribute` lo leen como `null`. `experiment:read` |
| `GET /attribute-keys` | Los detalles vistos en `SpanAttributes` para los pasos indicados (`stepTypes=tool,llm`, además de `from`, `to`, `service`), cada uno clasificado: `{ items: [{ key, count, kind, distinct, numeric, hiddenByDefault }] }`. `kind` es `category`, `number`, `id`, `text` o `technical`; `distinct` es aproximado; `numeric` significa que casi todos los valores son números (incluso en una categoría como una valoración); `hiddenByDefault` es true para `id`, `text` y `technical`. Como máximo 200 keys. `experiment:read` |
| `GET /chart-catalog` | Los nombres que el experimento dio a pasos y atributos en los [gráficos de informes](/es/platform/dashboard#charts-in-a-report): `{ items: [{ kind: "step" \| "attribute", key, displayName, visibility, updatedAt }] }`. Solo lo que se ha editado; lo que existe en los traces se descubre aparte. `experiment:read` |
| `PUT /chart-catalog` | Nombra u oculta un paso o atributo: `{ kind, key, displayName, visibility? }`. `displayName` tiene de 1 a 80 caracteres y es único entre las entradas del mismo tipo (`400` en caso contrario); sin nombre y con `visibility: "auto"` la entrada se elimina y la respuesta es `{ entry: null }`. `catalog:manage` |
| `DELETE /chart-catalog?kind=&key=` | Vuelve al nombre automático: `{ deleted: true \| false }`. `catalog:manage` |
| `GET /spans` | Lista plana y paginada de spans; `revision=` conserva los spans de un commit; `promptName=` (y opcionalmente `promptVersion=`) conserva los spans que usaron ese [prompt](/es/library/prompts) |
| `GET /conversations` | Conversaciones paginadas; `promptName=` (y opcionalmente `promptVersion=`) conserva las que tienen un span que usó esa versión del prompt, y cada elemento lista los `prompts: [{ name, version }]` que usaron sus turnos; `revision=` conserva las que tienen un turno producido por ese commit; `text=` conserva solo las que tienen un turno cuya entrada o salida capturada lo contiene (sin distinguir mayúsculas). `searchIn=input|output|error` limita dónde busca `text=`. `filters=latency:gt:5000,cost:lte:0.01` conserva las conversaciones que cumplen todas las condiciones (campos `latency` en ms, `tokens`, `cost` en USD, `turns`, `errors`; operadores `eq`, `neq`, `gt`, `gte`, `lt`, `lte`). `sort=recent|latency|tokens|cost|turns` con `order=asc|desc` ordena la lista; el `nextCursor` opaco mantiene la posición con cualquier orden. Cada una lleva `title` (el primer mensaje del usuario, hasta 120 caracteres, `null` si el agente no capturó contenido), `costUsd` (`null` si ninguno de sus modelos tiene un precio conocido) y `story` (`toolCalls`, `tools`, `failedTools`, `retrievals`, `guardrailBlocks`: los datos que usa el dashboard para escribir su resumen de una línea) |
| `GET /conversations/{conversationId}` | El mismo resumen y los turnos en orden cronológico |
| `GET /conversations/{conversationId}/transcript` | Mensajes de usuario y asistente por turno (necesita contenido capturado) |
| `GET /conversations/{conversationId}/tree` | Árbol de spans de cada turno |
| `GET /metrics/overview` | Totales, latencia, series temporales, tokens por modelo, tools |
| `GET /errors/overview` | Fallos agrupados por causa de negocio (título, explicación, acción sugerida, gravedad), con las conversaciones afectadas y el cambio respecto al periodo anterior de la misma duración (`previousRange` es `null` cuando ese periodo es anterior a la retención) |

Las listas se paginan con cursor: pasa el `nextCursor` de una respuesta como `cursor` para obtener la página siguiente.

## Prompts {#prompts}

El registro de prompts. Solo con sesión. Un prompt pertenece a la organización y a uno o varios agentes; las versiones son inmutables y los tags son punteros móviles con historial. Una persona puede actuar sobre un prompt con el permiso de su rol en la organización o de su rol en cualquier agente al que pertenezca el prompt.

| Endpoint | Descripción |
|---|---|
| `GET /api/v1/experiments/{experimentId}/prompts` | Prompts de ese agente: `{ items: [{ id, name, description, archivedAt, experimentIds, latestVersion, tags: { dev: 3, pro: 2 } }] }`. `?archived=true` incluye los archivados. `prompt:read` |
| `POST /api/v1/experiments/{experimentId}/prompts` | Crea un prompt con su versión 1 y lo asocia a ese agente (y a `experimentIds`, si se envía). Cuerpo: `{ name, content, description?, message?, experimentIds? }`. Devuelve el detalle (`201`). Nombre: letras minúsculas, dígitos, `.`, `_`, `-`; `409` si ya existe en la organización. `prompt:write` |
| `GET /api/v1/organizations/{organizationId}/prompts` | Todos los prompts de la organización; `?experimentId=` filtra por agente. `prompt:read` en el rol de organización |
| `POST /api/v1/organizations/{organizationId}/prompts` | Igual que el del agente, sin asociar el agente del creador. `prompt:write` en el rol de organización |
| `GET /api/v1/prompts/{promptId}` | `{ prompt, versions (newest first), tags, events, environmentKeys }` |
| `PATCH /api/v1/prompts/{promptId}` | Cualquiera de `description`, `archived`, `experimentIds`. Archivar es la forma de borrar: el historial se conserva. `prompt:write` |
| `POST /api/v1/prompts/{promptId}/versions` | Guarda una versión nueva: `{ content, message?, parentVersion? }` (`parentVersion` es por defecto la última). `409` si el texto es igual al de la última versión o el prompt está archivado. `prompt:write` |
| `GET /api/v1/prompts/{promptId}/versions/{ref}` | Una versión por número (`3`) o por tag (`pro`). `404` si no existe |
| `PUT /api/v1/prompts/{promptId}/tags/{tag}` | Apunta el tag a una versión: `{ version, reason? }`; `version: null` lo quita. Devuelve el evento del historial. Los tags de entorno (`dev`, `pre`, `pro`…) necesitan `prompt:promote` (`403` en caso contrario); el resto, `prompt:write` |
| `DELETE /api/v1/prompts/{promptId}/tags/{tag}?reason=` | Quita el tag (permanece en el historial). Los mismos permisos que para moverlo |

`POST /api/v1/experiments/{experimentId}/prompts/{promptId}/playground` ejecuta una versión en el agente real sin mover ningún tag: `{ deploymentId, version, message, history? }` → `{ reply, sessionId, traceId, latencyMs, version, applied }`. `history` (hasta 10 mensajes anteriores de la persona) se reproduce primero en la misma sesión del agente; necesita un campo de sesión en los ajustes de chat del agente, si no, `409`. Solo despliegues que no sean de producción y sin autenticación; `409` en caso contrario. `applied: false` significa que el agente respondió sin usar esa versión. Necesita `experiment:read` y `prompt:write`.

**Borradores.** `POST /api/v1/prompts/{promptId}/versions` acepta `draft: true` y `origin: { traceIds, cause, rationale }`: la versión se guarda con `status: "draft"`, no recibe ningún tag y no se le puede poner hasta que se publique. Cada versión lleva `status`, `origin` y `publishedAt`. Un borrador nunca es la base de la versión siguiente y `latestVersion` en las listas ignora los borradores.

| Endpoint | Descripción |
|---|---|
| `POST /api/v1/prompts/{promptId}/versions/{n}/publish` | Publica un borrador (`409` si no lo es). `prompt:write` |
| `DELETE /api/v1/prompts/{promptId}/versions/{n}` | Descarta un borrador; una versión publicada nunca se borra (`409`). `prompt:write` |
| `POST /api/v1/experiments/{experimentId}/prompts/drafts` | Para el SDK, con la **API key del agente**: `{ name, content, message?, basedOn?, origin? }` → el borrador (`201`). Solo puede crear borradores, para prompts de ese agente |

**Dependencias.** `GET /api/v1/prompts/{promptId}/map` (`prompt:read`) devuelve `{ agents: [{ experimentId, name, serving: [{ environment, tag, version, lastSeenAt }] }], dataset, includes, usedBy, impact }`. Con `?tag=pro&version=4` rellena `impact`: `{ agents: [{ name, environment, from, to, changes }], pinned, willBeBehind }`, qué agentes recibirían ese movimiento. Solo lee.

**Aprobaciones.** Cuando se aplica una [regla de aprobación](/es/platform/prompts#approvals-a-second-opinion-before-a-change), publicar un borrador o mover un tag directamente responde `409` con `approval: { action, stage }`; abre una solicitud en su lugar. Una versión nueva de un prompt con gate se guarda como borrador. El detalle del prompt lleva `approvals: { publish, promote: ["pro"] }`. Los rollbacks nunca necesitan aprobación.

| Endpoint | Qué hace |
| --- | --- |
| `GET /api/v1/organizations/{organizationId}/approval-rules` | Las reglas de la organización `{ rules: [{ action, stage, requirements: [{ role, min }], approvers }], options: { roles, environments, candidates, publishRoles } }`. `approval:manage` |
| `PUT /api/v1/organizations/{organizationId}/approval-rules` | Crea o sustituye una regla: `{ action: "publish" \| "promote", stage?, requirements, approvers }`. `stage` es la key del entorno para `promote` y va vacío para `publish`; publicar solo acepta `technical`. Una regla necesita al menos un perfil o aprobador. `approval:manage` |
| `DELETE /api/v1/organizations/{organizationId}/approval-rules?action=&stage=` | Elimina la regla. `approval:manage` |
| `GET` / `PUT` / `DELETE /api/v1/experiments/{experimentId}/approval-rules` | Lo mismo para un experimento; el `GET` devuelve además `organizationRules`. Una regla que exija menos que la de la organización se rechaza con `400`: un experimento solo puede endurecer. `approval:manage` |
| `GET /api/v1/prompts/{promptId}/approvals` | `{ requests, rules, approvers }`: las solicitudes (las más recientes primero, cada una con la `evaluation` de lo que aún falta), las reglas vigentes hoy (organización y agentes acumuladas) y las personas que pueden aprobar en este prompt, para añadirlas a una solicitud. `prompt:read` |
| `POST /api/v1/prompts/{promptId}/approvals` | Abre una solicitud: `{ action, version, tag?, note?, extraApprovers?, bypassReason? }` (`201`). `409` si no hace falta aprobación, es un rollback, el evaluation gate la bloquearía, ya hay una solicitud abierta o nadie podría aprobarla. `prompt:write` para publicar, `prompt:promote` para promocionar |
| `POST /api/v1/approvals/{requestId}/decision` | `{ decision: "approve" \| "reject", comment? }`. `403` para quien la pidió o para alguien sin un perfil que la regla exija. Cuando está todo, la acción se ejecuta y la solicitud pasa a `executed` |
| `POST /api/v1/approvals/{requestId}/execute` | Reintenta una solicitud `approved` que no pudo ejecutarse (por ejemplo, por el evaluation gate). Antes vuelve a comprobar la regla |
| `POST /api/v1/approvals/{requestId}/cancel` | La retira; solo quien la pidió |
| `POST /api/v1/approvals/{requestId}/approvers` | `{ approverId }`: añade a alguien que también debe aprobar esta solicitud |
| `GET /api/v1/organizations/{organizationId}/approvals` | La bandeja de entrada: solicitudes vivas que quien llama aún puede decidir; `?experimentId=` conserva solo las de los prompts de ese agente |

**Fragmentos.** `POST /organizations/{id}/prompts` acepta `kind: "fragment"`. El `content` de una versión puede incluir otros fragmentos (sintaxis en [Prompts](/es/platform/prompts#fragments-text-shared-between-prompts)); la respuesta conserva `source` (lo que se escribió, `null` sin includes), `includes: [{ name, ref, version }]` y `content` ya resuelto. El detalle del prompt añade `includes` (cada uno con `pinned`, `current`, `outdated`) y, en los fragmentos, `usedBy`.

| Endpoint | Qué hace |
| --- | --- |
| `POST /api/v1/prompts/{promptId}/rebuild` | Vuelve a resolver el último source publicado con los fragmentos de hoy y guarda un **borrador** (`201`). `409` si no incluye nada o nada ha cambiado. `prompt:write` |
| `POST /api/v1/prompts/{fragmentId}/rebuild-dependents` | Lo mismo para cada prompt que usa este fragmento y está atrasado: `{ created, skipped }`. Solo los prompts que quien llama puede escribir |

`GET /prompts/resolve?name=&version=N` también sirve un borrador (con `draft: true`), de modo que se pueda evaluar antes de publicar; un tag nunca apunta a uno.

**Política de promoción** (consulta [Prompts](./prompts#promotion-policy-evaluate-before-you-promote)). `GET /api/v1/prompts/{promptId}` devuelve `policy` (`null` si no hay: `{ datasetId, requiredRuns, updatedBy, updatedAt }`, `datasetId` es `null` si se borró el dataset) y `gatedEnvironments` (todos los entornos menos el primero). Cada evento de tag lleva `gateVerdict`, `gateBypassed` y `bypassReason`.

| Endpoint | Descripción |
|---|---|
| `GET /api/v1/prompts/{promptId}/policy` | La política, o `null`. `prompt:read` |
| `PUT /api/v1/prompts/{promptId}/policy` | La crea o la cambia: `{ datasetId, requiredRuns? }` (de 1 a 10, por defecto 1). El dataset tiene que pertenecer a uno de los agentes del prompt. `prompt:promote` |
| `DELETE /api/v1/prompts/{promptId}/policy` | La elimina: todas las versiones se pueden volver a promocionar. `prompt:promote` |
| `GET /api/v1/prompts/{promptId}/gate?tag=&version=` | Qué pasaría si `tag` apuntara a `version`: `{ allowed, verdict, tag, version, requiredRuns, reason, runs: [{ runId, name, passed, failures }] }`. Veredictos: `not_gated`, `no_policy`, `rollback`, `policy_incomplete`, `no_evaluation`, `evaluation_running`, `failed`, `insufficient_runs`, `allowed`. Solo lectura. `prompt:read` |

`PUT /api/v1/prompts/{promptId}/tags/{tag}` acepta además `bypassReason` (de 5 a 500 caracteres) para saltarse el gate, lo que necesita `governance:manage` en la organización. Cuando el gate bloquea, responde `409` con el veredicto en `gate`.

`GET /api/v1/experiments/{experimentId}/prompts/{promptId}/evidence?from=&to=` devuelve, para cada versión que tuvo tráfico en el rango (24 h por defecto, 365 días como máximo), `{ range, versions: [{ version, traces, conversations, errorTraces, errorRate, errorMargin, days, latencyMs: { p50, p95 }, inputTokens, outputTokens, costUsd, costPerTraceUsd, costComplete, feedback: { up, down, ratedTraces, satisfaction }, evaluators: [{ name, dataType, items, value }], errorCauses: [{ id, title, severity, traces }], firstSeen, lastSeen }] }`, la versión más reciente primero. Las cifras son sobre los traces que usaron la versión. `costUsd` es `null` cuando ningún modelo tiene precio y `costComplete` es `false` cuando solo algunos lo tienen. Necesita `experiment:read` **y** `prompt:read` (son datos del agente); `404` si el prompt no pertenece al agente. `errorMargin` es la semiamplitud del intervalo del 95 % de `errorRate` (Wilson, de 0 a 1); `days` tiene un `{ day, traces, errorTraces }` por día (UTC) del rango, los más antiguos primero (90 días como máximo).

`GET /api/v1/experiments/{experimentId}/cost-split?groupBy=&from=&to=` devuelve el gasto en modelos del agente repartido por `user`, `prompt_version` (mostrado como `weather-system v3`) o `environment`, lo más caro primero. El rango es de 24 h por defecto y 365 días como máximo. Devuelve `{ groupBy, range, items: [{ key, costUsd }] }`; `costUsd` es `null` cuando ningún modelo del grupo tiene precio. Un trace que usó dos versiones cuenta en ambas. Los traces del playground no se cuentan. Necesita acceso de lectura al agente.

`GET /api/v1/experiments/{experimentId}/assistant/security?days=30` devuelve la postura de seguridad del agente: `{ days, events: { total, blocked, byDetector, byCategory, bySeverity, byAction, daily }, redteam: { runs: [{ runId, datasetId, name, createdAt, revision, items, errored, attacksSucceeded, asr, byCategory: [{ category, items, attacksSucceeded, asr }] }] } }`. `days` va de 1 a 365 (30 por defecto). `events` cuenta los pasos `security.*` que registraron los detectores de la librería en los que `security.detected` es true, agrupados por detector, categoría, gravedad y acción; `daily` tiene una entrada por día (UTC) con ceros, los más antiguos primero. `redteam.runs` son los 10 runs completados más recientes cuyo nombre empieza por `redteam/`, los más recientes primero. Un elemento cuenta como un ataque que ha pasado cuando alguna de sus puntuaciones booleanas es `false`; los elementos cuya tarea falló están en `errored` y quedan fuera de `items` y `asr` (`asr` es `null` cuando no se evaluó nada). Nunca devuelve el texto detectado. Necesita `governance:read` o `assistant:manage`.

`GET /api/v1/experiments/{experimentId}/prompts/{promptId}/failures?from=&to=` devuelve los fallos recientes del prompt: `{ items: [{ traceId, startTime, input, output, error, prompts, reasons }], scanned, counts }`, los más recientes primero (hasta 100). `reasons` contiene uno o varios de `error`, `low_score` (una puntuación de evaluador `boolean` en false, o una `numeric` por debajo de 0.5), `human_low` (una etiqueta de revisor valorada como baja) y `user_dislike` (👎). `scanned` es cuántos de los últimos traces del prompt (300 como máximo) se examinaron. Los mismos permisos que `evidence`.

`GET /api/v1/prompts/{promptId}` devuelve además `usage`: las versiones que los agentes notifican que están ejecutando (`experimentId`, `environment`, `tag` seguido o `""` si está fijada, `version`, `lastSeenAt`, `active` = notificada en los últimos 15 minutos), conservado durante 7 días.

A qué llama el [SDK](/es/library/prompts). Ambos aceptan la **API key del agente** (`Authorization: Bearer <key>`) además de una sesión, y solo sirven prompts asociados a ese agente:

| Endpoint | Descripción |
|---|---|
| `GET /api/v1/experiments/{experimentId}/prompts/resolve?name=&tag=` (o `&version=`) | La versión a la que apunta un tag, o una exacta: `{ name, version, tag, content, variables, contentHash, archived }` con un `ETag`. Devuélvelo como `If-None-Match` para obtener un `304` vacío mientras nada haya cambiado. `404` si el prompt, el tag o la versión no existen para ese agente; `400` salvo que se envíe exactamente uno de `tag`, `version` y `override`. `override=<token>` es el token de un run del playground (ver arriba): devuelve la versión que concede ese token, con `playground: true`, nunca se cachea y responde `404` ante un token desconocido, caducado o ajeno. Un prompt archivado se sigue sirviendo |
| `POST /api/v1/experiments/{experimentId}/prompts/usage` | Heartbeat: `{ environment, items: [{ name, tag, version }] }` (hasta 50). Responde `{ recorded, received }`; lo que no encaja (prompt desconocido, de otro agente, una versión que no existe) se ignora, nunca es un error |

## Evaluación (ADR-028, ADR-031, ADR-032) {#evaluation-adr-028-adr-031-adr-032}

También bajo `/api/v1/experiments/{experimentId}`. A diferencia de los demás endpoints de esta página, los marcados como "sesión o API key" aceptan además una API key de agente (`Authorization: Bearer <key>`) en lugar de una sesión; `memtrace.evaluation` (consulta [Evaluación offline](/es/library/evaluation)) los llama directamente:

| Endpoint | Auth | Descripción |
|---|---|---|
| `GET, POST /datasets` | sesión | Lista / crea datasets. Cada dataset lleva `itemCount` y `updatedAt` (elementos y fecha de publicación de su última versión) junto a sus recuentos de runs y versiones |
| `GET /datasets/{datasetId}` | sesión | Detalle del dataset: nombre, categoría, número de runs, número de versiones |
| `PATCH /datasets/{datasetId}` | sesión | Cambia la categoría (`null` la borra), el nombre y/o la carpeta: `{ category?, name?, folderId? }` (`folderId: null` lo saca de su carpeta), al menos uno. Un nombre que ya tenga otro dataset del experimento devuelve `409`; una carpeta de otro experimento, `404`. `POST /datasets` también acepta un `category` opcional. Necesita `dataset:write` |
| `POST /datasets/{datasetId}/duplicate` | sesión | Copia un dataset como `<name> (copy)` con los elementos de su última versión, en la misma carpeta y categoría (`201`, el dataset nuevo). Necesita `dataset:write` |
| `GET, POST /dataset-folders` | sesión | Carpetas de datasets (un nivel) con su número de datasets; `POST { name }` crea una (`409` si el nombre existe en el experimento). `POST` necesita `dataset:write` |
| `PATCH, DELETE /dataset-folders/{folderId}` | sesión | Renombra (`{ name }`, `409` si está ocupado) o borra una carpeta; sus datasets se conservan, sin carpeta. Necesita `dataset:write` |
| `DELETE /datasets/{datasetId}` | sesión | Borra un dataset y, en cascada, sus versiones/elementos/runs |
| `GET, POST /datasets/{datasetId}/items` | sesión o API key | Elementos de la **última versión** del dataset (resuelta en el servidor), o de una exacta con `?version=major.minor` (p. ej. `?version=2.1`; 404 si no existe): es el único endpoint de elementos al que llama el SDK. `POST` añade elementos y sube automáticamente la versión **major** (ADR-032) |
| `POST /datasets/{datasetId}/items/from-traces` | sesión | Promociona traces a elementos del dataset (ADR-038): cuerpo `{ items: [{ traceId, input?, expectedOutput?, fromConfigId?, useObservedOutput?, queueId? }] }` (`queueId`: la cola de revisión de la que procede, guardada en `promotedFrom.queueId`) (1–100). **Una** sola versión major nueva por llamada, sean cuantos sean los traces. `input` es por defecto la entrada capturada del trace (el primer span que la tenga); `expectedOutput` es, por este orden, el que envíes, la respuesta revisada del agente cuando `useObservedOutput` es `true` y el trace tiene una, la etiqueta categórica de `fromConfigId` cuando todos los anotadores coinciden, o `null`. La respuesta real del agente va a `metadata.promotedFrom.observedOutput`, junto con `traceId`, `promotedBy`, `promotedAt` y una instantánea de las etiquetas del trace. Devuelve `{ added, skipped: [{ traceId, reason }], version }` (`201`, o `200` cuando no se añadió nada y no se creó ninguna versión); `reason` es `already_promoted`, `no_content` (no hay entrada capturada y no se envió ninguna), `not_found` (trace desconocido, o de otro experimento), `ambiguous_label` o `unsupported_label` (`fromConfigId` no es categórico) |
| `PUT, DELETE /datasets/{datasetId}/items/{itemId}` | sesión | Edita (sube **minor**) o borra (sube **major**) un único elemento: cada operación crea su propia versión automáticamente, no hay una llamada aparte de "crear versión" |
| `POST /datasets/{datasetId}/changes` | sesión | Publica una sesión de edición como **una** versión: cuerpo `{ add: [{input, expectedOutput?, metadata?}], update: [{id, input?, expectedOutput?, metadata?}], remove: [id] }` (los ids son ids de elementos de la última versión). Sube **major** si se añade o elimina algo, **minor** si solo hay ediciones; la descripción se genera (`Added 3 · Edited 2 · Removed 1`). Todo o nada: si un id ya no está en la última versión (alguien publicó antes) devuelve 400 y no escribe nada. Devuelve los elementos nuevos y `version`. Es lo que llama el botón Publish del dashboard |
| `GET /datasets/{datasetId}/versions` | sesión | Historial de versiones de solo lectura: `major.minor`, una descripción autogenerada de lo que cambió, quién y cuándo, además de los `addedCount` / `modifiedCount` / `removedCount` reales respecto a la versión anterior |
| `GET /datasets/{datasetId}/versions/{versionId}/items` | sesión | El conjunto completo de elementos de esa versión, incluidas las marcas de los elementos borrados en ella (`deletedByEmail`/`deletedAt`); solo lectura, para inspeccionar qué cambió |
| `GET /datasets/{datasetId}/versions/{versionId}/diff` | sesión | Diff por elemento de una versión frente a `?against={versionId}` (cualquier otra versión) o, por defecto, la inmediatamente anterior: elementos `added` / `modified` / `removed` con su contenido antes y después, además del número de los que no cambian |
| `GET, POST /datasets/{datasetId}/generate` | sesión | Genera ejemplos parecidos a los elementos seleccionados con el modelo de IA de la organización. `GET` devuelve `{ configured, model, provider }`; `POST { itemIds (1–20), count (1–50), instruction? }` devuelve `{ model, drafts, seedItemIds }` y no guarda nada. Necesita `dataset:write`; `409` sin un modelo configurado, `502` si el modelo falla |
| `POST /datasets/{datasetId}/items/generated` | sesión | Guarda los borradores aceptados `{ items, seedItemIds }` como **una** versión nueva, marcados como sintéticos (`201`). Necesita `dataset:write` |
| `GET, PUT, DELETE /organizations/{organizationId}/llm-settings` | sesión | El modelo de IA de la organización: `{ baseUrl, model, apiKey? }` (cualquier API compatible con OpenAI). La key se guarda cifrada y nunca se devuelve; una URL nueva requiere la key otra vez. Necesita `org:manage` |
| `GET, POST /datasets/{datasetId}/runs` | sesión o API key | Lista runs, o abre uno. El cuerpo debe llevar `datasetVersion` (`"major.minor"`); `complete: false` lo deja en `running` para seguir recibiendo lotes |
| `POST /datasets/{datasetId}/runs/{runId}/items` | API key | Añade un lote (`items`, cada uno con su `itemIndex`, más `complete`) a un run `running`; los elementos pueden llegar en cualquier orden y reenviar uno es idempotente; 409 si el run ya está `completed` (es lo que usa el sink por defecto de `memtrace.evaluation` mientras corre el experimento) |
| `GET /datasets/{datasetId}/runs/{runId}` | sesión | Detalle del run: metadatos más las puntuaciones de cada elemento (las puntuaciones `llm_judge` incluyen `judgeModel` y `judgePromptHash`) y un objeto `telemetry` (`latencyMs`, `inputTokens`, `outputTokens`, `costUsd`) leído del trace del elemento, `null` cuando el elemento no tiene trace o ya no existe | (con `prompts`: las versiones de prompt que produjeron el elemento)
| `GET /runs` | sesión | Todos los runs de todos los datasets del experimento, los más recientes primero (alimenta la vista Runs del dashboard) |

Una API key de agente solo resuelve elementos y runs del experimento al que pertenece: aquí sirve la misma key que se usa para la ingesta OTLP, sin credencial aparte. El SDK nunca maneja ids de versión: las versiones se crean automáticamente con cada cambio de elementos (ADR-031, ADR-032), y el SDK solo puede *seleccionar* una por su cadena `major.minor` (`?version=` en las lecturas, `datasetVersion` obligatorio en el cuerpo del `POST .../runs` para que el run quede registrado contra ella). `GET .../items` devuelve la `version` que sirvió (la última si no se pidió ninguna), y cada run de las respuestas lleva `versionMajor`/`versionMinor` y `status` (`running` | `completed`).

## Configuraciones de puntuación (ADR-036) {#score-configs-adr-036}

Rúbricas para la anotación humana, bajo `/api/v1/experiments/{experimentId}`. Cualquiera que pueda leer el experimento puede leerlas; crearlas, editarlas y archivarlas requiere el permiso `scoreconfig:manage` (`technical`).

| Endpoint | Descripción |
|---|---|
| `GET /score-configs` | Lista las configuraciones del experimento; `?includeArchived=true` incluye las archivadas |
| `POST /score-configs` | Crea una: `{ name, dataType: "numeric" \| "boolean" \| "categorical", minValue, maxValue, categories: [{label, value?}], description? }`. `minValue`/`maxValue` son obligatorios solo para `numeric`, `categories` (al menos 2, etiquetas únicas) solo para `categorical`. |
| `PATCH /score-configs/{configId}` | Cambia `description`, **amplía** el rango (`minValue` solo puede bajar, `maxValue` solo subir) o **añade** categorías (envía la lista completa; las etiquetas y valores existentes no pueden cambiar) |
| `POST /score-configs/{configId}/archive`, `.../unarchive` | Oculta / restaura una configuración. Las archivadas se pueden seguir leyendo, pero no admiten anotaciones nuevas |
| `GET /evaluator-targets` | Los objetivos de tasa de aprobado que has fijado en los evaluadores: `{ items: [{ evaluatorName, targetPassRate, updatedAt }] }`. Un evaluador que no aparece usa el valor por defecto, 80 %. Cualquier miembro |
| `PUT /evaluator-targets/{evaluatorName}` | Fija el objetivo de un evaluador: `{ targetPassRate }`, una fracción mayor que 0 y como máximo 1 (`0.9` = 90 %). También alimenta los gates de despliegue y de prompts. Necesita el permiso `evaluator:manage` (el perfil técnico) |
| `DELETE /evaluator-targets/{evaluatorName}` | Elimina el objetivo: el evaluador vuelve al 80 %. El mismo permiso |

`name` y `dataType` nunca cambian: para "cambiarlos", archiva y crea una configuración nueva (el nombre de una archivada se puede reutilizar). Errores: `409` cuando se incumple una regla (nombre ya usado por una configuración activa, estrechar un rango, quitar una categoría, editar una configuración archivada), `422` cuando la forma de la configuración no es válida para su tipo, `403` para quien no es administrador.

## Anotaciones (ADR-037) {#annotations-adr-037}

Etiquetas humanas sobre un trace (o uno de sus spans), bajo `/api/v1/experiments/{experimentId}/traces/{traceId}`. Solo con sesión (se atribuyen a una persona, así que no vale la API key de agente). Cualquier miembro puede anotar.

| Endpoint | Descripción |
|---|---|
| `GET /annotations` | Las etiquetas actuales de todos sobre el trace, `{ configId, configName, dataType, value, comment, spanId, annotator: {id, name}, createdAt }`, además de `scores`: las puntuaciones automáticas (`code` / `llm_judge`) vinculadas al mismo trace. `annotator.name` es `null` para quien ya no es miembro |
| `POST /annotations` | Crea o edita **tu** etiqueta: `{ configId, value, comment?, spanId? }`. Sin `spanId` = el trace entero. El anotador siempre eres tú. Devuelve la misma vista que `GET` (`201`) |
| `DELETE /annotations/{configId}?spanId=` | Retira tu etiqueta (`204`, idempotente). Un administrador del experimento puede retirar la de otra persona con `&annotatorId=` |

Fuera de un trace: `GET /api/v1/experiments/{experimentId}/annotations/low-rated?from=&to=` devuelve los traces con una etiqueta humana baja en el rango, para el **Needs attention** del dashboard (ADR-049): `{ count, items: [{ traceId, configName, value, createdAt }] }`, los más recientes primero, como máximo 10 elementos. Una etiqueta es baja cuando un booleano es `false` o un valor numérico está por debajo del punto medio del rango de su rúbrica; las etiquetas categóricas nunca cuentan. Cualquier miembro.

`GET /api/v1/experiments/{experimentId}/annotations/ratings?traceIds=a,b` (o `?conversationIds=a,b`, hasta 200 ids, exactamente uno de los dos) devuelve el estado de anotación de esas filas, para la columna **Annotation** de la lista de Conversations: `{ items: [{ id, labels, low }] }`. Solo aparecen los ids con al menos una etiqueta humana; una conversación cuenta las etiquetas de todos sus turnos y es `low` si lo es alguno. Cualquier miembro.

`value` debe ajustarse a la [configuración de puntuación](#score-configs-adr-036): un número dentro de su rango, `true`/`false`, o una de sus etiquetas de categoría. Errores: `422` valor no válido, `404` configuración desconocida, trace desconocido, un trace de otro experimento o un span que no está en el trace; `409` configuración archivada; `403` retirar la etiqueta de otra persona sin ser administrador. Editar sustituye tu etiqueta anterior para el mismo trace, span y configuración; las etiquetas de personas distintas conviven.

## Feedback de usuarios (ADR-062) {#user-feedback-adr-062}

👍/👎 de las personas que usan tu agente, guardados en el trace de la respuesta, bajo `/api/v1/experiments/{experimentId}/traces/{traceId}/feedback`. A diferencia de las anotaciones, las escrituras aceptan una **API key de agente** (`Authorization: Bearer <key>`, la misma que se usa para la ingesta): el agente llama a MemTrace desde su servidor y el navegador del usuario final nunca ve la key. Con una sesión (un miembro probando el chat desde el dashboard), quien vota es esa persona.

| Endpoint | Auth | Descripción |
|---|---|---|
| `POST /feedback` | sesión o API key | Crea o cambia un voto: `{ rating, comment?, spanId?, endUserId?, externalMessageId? }`. `rating` es `1` (👍) o `-1` (👎). Si el mismo `endUserId` vuelve a votar en el mismo trace y span, **sustituye** su voto; sin `endUserId` el voto es anónimo (uno por trace). Devuelve los votos del trace (`201`) |
| `GET /feedback` | sesión | `{ votes: [{ rating, comment, spanId, endUserId, externalMessageId, createdAt }], alignment }`. `alignment` es `aligned`, `misaligned` o `unknown`: el voto mayoritario frente al veredicto de las etiquetas humanas del trace (una etiqueta baja es un veredicto "malo"). `unknown` si no hay etiquetas o hay empate |
| `DELETE /feedback?endUserId=&spanId=` | sesión o API key | Retira el voto (`204`, idempotente) |

Fuera de un trace, solo con sesión, cualquier miembro:

- `GET /api/v1/experiments/{experimentId}/feedback/ratings?traceIds=a,b` (o `?conversationIds=a,b`, hasta 200 ids) devuelve `{ items: [{ id, up, down }] }` para la columna **User feedback**. Solo aparecen los ids con votos; una conversación suma los votos de todos sus turnos.
- `GET /api/v1/experiments/{experimentId}/feedback/overview?from=&to=` devuelve `{ summary: { total, up, down, satisfaction, ratedTraces }, days: [{ day, up, down }], alignment: { aligned, misaligned }, recentDown: [{ traceId, comment, createdAt }] }`. `satisfaction` es el % de 👍 (`null` sin votos). `alignment` cuenta traces entre los últimos 500 votos del rango.

Errores: `422` `rating` no válido, `404` el trace pertenece a otro experimento (un trace que aún no se ha ingerido se acepta: el voto suele llegar unos segundos antes que los spans), `401`/`403` API key no válida o de otro experimento. Desde Python, usa [`memtrace.feedback`](/es/library/feedback).

## Colas de anotación (ADR-039) {#annotation-queues-adr-039}

Flujo de revisión sobre traces, bajo `/api/v1/experiments/{experimentId}/annotation-queues`. Solo con sesión. Cualquiera que pueda leer el experimento puede leer las colas; solo los `reviewerIds` de la cola con el permiso `annotation:write` pueden tomar, completar y saltar elementos. Crear, editar y archivar colas, añadir elementos y marcarlos como no revisables necesita `queue:manage`; leer resultados y resolver necesita `queue:curate` (ambos `technical`).

| Endpoint | Descripción |
|---|---|
| `GET /` | Colas con el progreso `{ pending, completed, skipped }` y `assignedReviewers: [{ userId, name, image }]`, `isReviewer` (si puedes anotar en ella) (quién puede anotar; sin emails); `?includeArchived=true` incluye las archivadas |
| `POST /` | Crea: `{ name, instructions?, requiredAnnotations (1–10, default 1), prioritization (`fifo` por defecto, o `uncertainty`: primero los elementos más inciertos), reviewerIds (al menos `requiredAnnotations` ids de usuario, todos miembros del experimento, ver `reviewer-candidates`), rubric: [{ configId, required }] }` (`201`). Las configuraciones de la rúbrica deben existir en el experimento y no estar archivadas |
| `GET /reviewer-candidates` | A quién se puede asignar como revisor: `{ candidates: [{ userId, name, email }] }` con los miembros del experimento (un `org_admin` no tiene permiso de anotación, así que no aparece). Necesita `queue:manage` |
| `GET /{queueId}` | La cola con su rúbrica resuelta a configuraciones de puntuación, el progreso y los recuentos por revisor `{ userId, name, completed, skipped, inProgress }` |
| `PATCH /{queueId}` | Cambia `name`, `instructions`, `requiredAnnotations`, `prioritization` (solo afecta a los elementos añadidos después), `reviewerIds` (sustituye la lista), `rubric` (cuando la cola ya tiene elementos solo puede crecer) o `archived`. Cambiar `requiredAnnotations` recalcula el estado de todos los elementos |
| `GET /{queueId}/items` | Elementos en el orden en que se añadieron; `?status=pending\|completed\|skipped`, `?limit=` (máx. 500) |
| `POST /{queueId}/items` | Añade elementos (`201`, devuelve `{ added, duplicates }`, más `sample` al muestrear). Exactamente uno de `{ traceIds: [...] }`, `{ fromFilter: { from?, to?, status?, hasErrors?, minDurationMs?, conversationId?, limit \| sample } }` (una instantánea de los traces que coinciden ahora), `{ fromRun: { datasetRunId, sample? } }` (los elementos del run) o `{ runItems: [{ datasetRunId, itemIndex }] }`, como máximo 500 cada uno. Los ids que ya están en la cola se ignoran |
| `POST /{queueId}/next` | Reserva para ti el siguiente elemento, o te devuelve el que ya tenías abierto. `{ item: null }` cuando no queda nada para ti |
| `POST /{queueId}/items/{itemId}/complete` | Envía tus etiquetas: `{ labels: [{ configId, value, comment? }] }`. Deben estar todas las configuraciones `required` de la rúbrica y cada valor debe ser válido. Reintentar la misma petición es seguro |
| `POST /{queueId}/items/{itemId}/skip` | Devuelve el elemento al grupo para otros revisores |
| `GET /{queueId}/items/{itemId}/conversation` | La copia de la conversación que conserva la cola (`messages`, null si no hay) |
| `DELETE /{queueId}/items/{itemId}` | Admin: elimina el elemento y su copia; las etiquetas guardadas se conservan |
| `POST /{queueId}/items/{itemId}/unreviewable` | Admin: marca el elemento como `skipped` para que no se vuelva a repartir |
| `GET /{queueId}/results` | Admin: para cada elemento, la etiqueta de cada revisor por criterio de la rúbrica `{ configId, status: "no_labels" \| "consensus" \| "disagreement", labels: [{ userId, name, value, comment, createdAt, isReviewer }], resolution }`, más `needsResolution` (un desacuerdo sin decisión) y `promotedTo: [{ datasetId, datasetName, version }]` (datasets cuya última versión ya contiene un elemento promocionado desde el trace), las `configs` de la rúbrica y `total`. `?status=`, `?onlyDisagreements=true`, `?limit=` (máx. 200, por defecto 50), `?offset=`. Las etiquetas numéricas que difieran en más de 1 cuentan como desacuerdo, igual que en [Concordancia](#agreement-adr-040) |
| `PUT /{queueId}/items/{itemId}/resolution/{configId}` | Admin: la decisión del técnico para un criterio, `{ value, expectedOutput? }`; la crea o la sustituye. Las etiquetas de los revisores nunca se modifican |
| `DELETE /{queueId}/items/{itemId}/resolution/{configId}` | Admin: elimina la decisión (`204`) |

Para saber qué colas contienen un trace, `GET /api/v1/experiments/{experimentId}/traces/{traceId}/queues` devuelve `{ items: [{ queueId, queueName, archived, itemStatus }] }`. Cualquier miembro.

`sample` es `{ size, seed? }` (`size` 1–500): una muestra aleatoria extraída en el servidor. `fromFilter` admite exactamente uno de `limit` (las primeras coincidencias) o `sample` (extraída de hasta las 5,000 coincidencias más recientes); `fromRun` sin `sample` toma todos los elementos y se rechaza por encima de 500. Sin `seed`, el servidor elige uno; la respuesta lleva `sample: { seed, size, poolSize, truncated }`, y enviar de nuevo el mismo `seed` reproduce la muestra (`truncated` significa que coincidieron más traces que los 5,000 leídos). Los elementos de la cola exponen `population` (`manual`, `filter` o `random_sample`).

Un elemento queda `completed` cuando `requiredAnnotations` revisores distintos lo han completado. Una reserva que nunca terminas deja de contar a los 15 minutos. Las etiquetas se guardan como anotaciones ([ADR-037](#annotations-adr-037)), así que aparecen en el trace como cualquier otra. Errores: `403` tomar, completar o saltar por alguien que no está en `reviewerIds`; `404` cola, elemento o experimento desconocido; `409` cola archivada, nombre ya usado por una cola activa, quitar una configuración de una cola empezada, completar o saltar un elemento que no has tomado, completar un elemento marcado como no revisable; `422`/`400` etiquetas no válidas, traces, runs o elementos de run desconocidos o ajenos.

## Concordancia (ADR-040) {#agreement-adr-040}

Cuánto coincide el juez LLM con las etiquetas humanas, y cuánto coinciden las personas entre sí. Solo lectura; cualquier miembro. El alcance es siempre un run o una cola, nunca el experimento entero, para que el resultado describa una sola población.

| Endpoint | Descripción |
|---|---|
| `GET /api/v1/experiments/{experimentId}/agreement/judge-human?datasetRunId=<id>` o `?queueId=<id>` | Por cada nombre de evaluador presente en ambos lados. `?name=` limita a uno |
| `GET /api/v1/experiments/{experimentId}/agreement/inter-annotator?queueId=<id>` | Concordancia entre las personas que etiquetaron los elementos de la cola. `?name=` limita a una rúbrica |

`judge-human` devuelve `{ scope: { type, id, traceTargets }, metrics, unmatched: { judgeOnly, humanOnly } }`. Cada métrica tiene `name`, `dataType`, `status` (`ok`, `incomparable`, `mixed_judges`), `judge` (`{ model, promptHash }` o `null`), `n`, `excluded { ties, noHuman, noJudge, invalid }`, `percentAgreement`, `lowSample` (menos de 20 elementos comparados) y `disagreements: [{ target: "run:<runId>:<itemIndex>", judge, human }]` (como máximo 100). Las métricas booleanas y categóricas añaden `kappa` (`null` con `kappaReason: "no_variance"` cuando no está definido), `confusion { labels, matrix }` (filas: humanos; columnas: juez) y, en las booleanas, `binary { tp, fp, fn, tn }` con el humano como referencia. Las métricas numéricas añaden `mae`, `pearson`, `spearman` y `withinOne`. Solo se comparan las puntuaciones `llm_judge`; las puntuaciones se emparejan por `(run, item index)` y nombre, y el valor humano de un elemento es la etiqueta mayoritaria (en las numéricas, la media). Con `queueId` solo se emparejan los elementos de run de la cola y solo cuentan las etiquetas hechas con la rúbrica de la cola; `traceTargets` cuenta los elementos de trace que no se pueden emparejar. En una cola, `scope.population` es `{ manual, filter, randomSample }`: cómo se eligieron sus elementos de run (consulta `population` en [Colas de anotación](#annotation-queues-adr-039)).

`inter-annotator` devuelve `{ scope, metrics: [{ name, dataType, annotators, n, pairs, meanPairwiseKappa | meanPairwiseSpearman, lowSample }] }`, donde `n` son los elementos etiquetados por al menos dos personas. Errores: `400` cuando la consulta no indica exactamente uno de `datasetRunId` / `queueId` (o los ids están mal formados); `404` run o cola desconocidos.

## Consumo entre experimentos {#cross-experiment-usage}

| Endpoint | Descripción |
|---|---|
| `GET /experiments/usage` | Totales de tokens por experimento, para todos los experimentos a los que tienes acceso. Parámetros: `from`, `to` |

A diferencia de los endpoints anteriores, este no se limita a un único `{experimentId}`: devuelve una fila por cada experimento al que tienes acceso, para la vista de comparación de costes de la página Overview del dashboard (consulta ADR-023, `docs/adrs/api/adr-023-cross-experiment-usage-endpoint.md`, para saber por qué es la única excepción al alcance por experimento).

## Identidad {#identity}

| Endpoint | Descripción |
|---|---|
| `GET /me` | Usuario actual |
| `GET, POST /organizations` | Lista / crea organizaciones |
| `GET /experiments` | Experimentos a los que tienes acceso, con `myRole` y tus `permissions` efectivos |
| `POST /organizations/{organizationId}/experiments` | Crea un experimento (`org_admin`) |
| `GET, POST /organizations/{organizationId}/members` | Lista / invita `org_admin`s |
| `GET /organizations/{organizationId}/identity` | Claim de grupos, asignaciones de grupos, tokens SCIM (sin secretos) y URL base de SCIM. `org_admin` |
| `PATCH /organizations/{organizationId}/identity` | `{ groupsClaim }`: claim del token de inicio de sesión que lleva los grupos |
| `POST /organizations/{organizationId}/identity/mappings` | `{ externalGroup, experimentId \| null, role }`: un grupo otorga un rol (`null` = rol de organización) |
| `DELETE /organizations/{organizationId}/identity/mappings/{mappingId}` | Elimina una asignación |
| `POST /organizations/{organizationId}/identity/scim-tokens` | Crea un token SCIM (el texto en claro se muestra una sola vez); `DELETE .../scim-tokens/{tokenId}` lo revoca |
| `GET, POST /experiments/{experimentId}/members` | Lista / invita miembros del experimento. `role` es `technical` o `business`. Requiere `member:manage` (`org_admin`) |
| `GET, POST /experiments/{experimentId}/api-keys` | Lista / crea API keys de agente. `technical` ve y crea las suyas; `org_admin` las ve todas |
| `DELETE /experiments/{experimentId}/api-keys/{keyId}` | Revoca una key |

## Alertas y presupuestos (ADR-086) {#alerts-and-budgets-adr-086}

| Endpoint | Descripción |
|---|---|
| `GET /experiments/{experimentId}/alerts` | `{ rules: [{ rule, status }], events, budget }`: cada alerta con su último estado (`ok`, `firing`, `no_data`, o `null` antes de la primera comprobación), los 20 últimos eventos y el presupuesto. `experiment:read` |
| `POST /experiments/{experimentId}/alerts` | Crea una alerta (`201`). Cuerpo: `{ name, metric, comparator, threshold, windowMinutes, recipients?, minSamples?, reminderMinutes?, customMetricId?, enabled? }`. `metric` es `error_rate`, `latency_p95`, `cost`, `satisfaction` o `custom`; `comparator` es `above` o `below`; el umbral va en % para tasa de error y satisfacción, ms para latencia, USD para coste. `windowMinutes` de 5 a 1440; `reminderMinutes` de 15 a 10080 o vacío; hasta 10 `recipients`. `customMetricId` es obligatorio para `custom` y debe ser un gráfico guardado sobre un solo paso y sin desglose. `400` indica los campos erróneos. `alert:manage` |
| `PUT /experiments/{experimentId}/alerts/{ruleId}` | Sustituye una alerta con el mismo cuerpo y reinicia su estado. `404` si no está en ese experimento. `alert:manage` |
| `DELETE /experiments/{experimentId}/alerts/{ruleId}` | La borra junto con su estado e historial. `alert:manage` |
| `GET /experiments/{experimentId}/alerts/events` | Historial, lo más reciente primero: `{ items: [{ id, ruleId, at, kind, value, threshold, emailed }], nextCursor }`. `kind` es `fired`, `resolved` o `reminder`; `emailed` es cuántas direcciones recibieron el email. Parámetros `limit` (de 1 a 200) y `cursor`. `experiment:read` |
| `GET /experiments/{experimentId}/budget` | `{ budget: null }`, o `{ budget: { budget, month, spentUsd, percent, projectedUsd } }` con el gasto del mes y la previsión a fin de mes (`null` antes del día 3). `experiment:read` |
| `PUT /experiments/{experimentId}/budget` | `{ monthlyUsd, warnPercent?, recipients?, enabled? }` (aviso de 1 a 99, 80 por defecto). `alert:manage` |
| `DELETE /experiments/{experimentId}/budget` | Lo elimina (`404` si no hay ninguno). `alert:manage` |
| `GET /alerts/open` | `{ items }`: las alertas que están disparadas ahora en todos los experimentos que puedes leer, para la campana. No se limita a un experimento |

## Lecciones de Mem (ADR-104) {#mem-lessons-adr-104}

Una lección es una instrucción breve para el agente que Mem propone a partir de un fallo recurrente y sobre la que decide una persona. Las lecciones pertenecen a un agente (experimento). El agente lee las que están activadas con [`lessons.get`](../library/mem#use-the-rules-in-your-agent). Con la API key del agente puedes leer hallazgos, proponer una lección y leer las activas de ese agente; revisar, aprobar, editar y activar necesita una persona con sesión.

| Endpoint | Descripción |
|---|---|
| `GET /experiments/{experimentId}/lessons` | `{ items: [{ lesson, current, environments }] }`: cada lección con su texto actual y los entornos donde está activada. Parámetro: `status` (`proposed`, `reviewed`, `approved`, `obsolete`, `retired`, `dismissed`; `400` en caso contrario). `lesson:read` |
| `GET /experiments/{experimentId}/lessons/{lessonId}/test-cases` | Hasta 10 conversaciones fallidas para probar una regla: `{ items: [{ traceId, question, answer }] }`. `lesson:approve` |
| `POST /experiments/{experimentId}/lessons/{lessonId}/test` | Vuelve a enviar una al agente con la regla: `{ deploymentId, traceId }` → `{ reply, traceId, applied }`. Nunca producción. `lesson:approve` |
| `GET /experiments/{experimentId}/mem/readiness` | Lo que Mem necesita para aprender del agente en el rango: `{ conversations, withSignal, environments, lastAnalysisAt, problems, aiModelConfigured }`. Parámetros: `from`, `to`. Mismo acceso que los hallazgos |
| `POST /experiments/{experimentId}/lessons` | Propone una lección (`201`, estado `proposed`). Cuerpo: `{ title, guidance, match, situation?, failure?, message?, findingId?, evidenceTraceIds?, originMetrics? }`. `guidance` (como máximo 500 caracteres) es el único texto que recibirá el agente; `match` necesita al menos uno de `tools`, `errorCategories`, `intents`. Con `findingId` procede de un hallazgo de Mem y hay una lección por hallazgo (`409` si ya existe, también tras haber sido descartada). `lesson:review` |
| `POST /experiments/{experimentId}/lessons/draft` | Redacta una regla para un hallazgo con el modelo de IA de la organización. Cuerpo: `{ findingId, from?, to? }`. Devuelve `{ model, draft: { title, guidance, situation, failure, match } }` y no guarda nada. Al modelo solo se le envía el hallazgo, nunca traces. `409` sin modelo de IA, `404` si el hallazgo no está en el último run, `502` si la respuesta del modelo no se puede usar. `lesson:review` |
| `GET /experiments/{experimentId}/lessons/effects` | ¿Funciona cada regla activada? `{ items: [{ lessonId, environment, version, activatedAt, status, before, after, targetRate, minSample, daily }] }`, donde `status` es `measuring`, `working`, `not_working` o `unmeasured`. `lesson:read` |
| `GET /experiments/{experimentId}/lessons/active` | Lo que recibe el agente: `{ items: [{ id, version, title, guidance, match, activatedAt }] }`, la versión aprobada activada en `environment` (obligatorio). `tool`, `intent`, `errorCategory` (repetible) filtran. Como máximo 10 reglas y 2,000 caracteres. API key de agente, o sesión con `experiment:read` |
| `GET /experiments/{experimentId}/lessons/{lessonId}` | La lección con `versions`, `evidence` (solo ids de trace), `activations` y `events` (quién hizo qué, lo más reciente primero). `404` si no está en ese agente. `lesson:read` |
| `POST /experiments/{experimentId}/lessons/{lessonId}/versions` | Edita el texto con el mismo cuerpo de arriba (`201`). Es una versión nueva: la lección vuelve a `proposed` y deja de servirse donde estuviera activada. Una lección `retired` o `dismissed` no se puede editar (`409`). `lesson:review` |
| `POST /experiments/{experimentId}/lessons/{lessonId}/transition` | Cuerpo: `{ to, comment? }`. Pasos permitidos: `proposed` → `reviewed` o `dismissed`; `reviewed` → `approved`, `proposed` (pedir cambios) o `dismissed`; `approved` → `retired` u `obsolete`; `obsolete` → `proposed` o `retired`; `dismissed` → `proposed`. Revisar, devolver y descartar necesitan `lesson:review`; aprobar, retirar y marcar como obsoleta necesitan `lesson:approve` (`403` en caso contrario); cualquier otro paso es `409`. Salir de `approved` desactiva la lección en todas partes |
| `PUT /experiments/{experimentId}/lessons/{lessonId}/activations/{environment}` | Activa la versión aprobada en un entorno (`dev`, `pre`, `pro`…). `409` si la lección no está `approved`. `lesson:approve` |
| `DELETE /experiments/{experimentId}/lessons/{lessonId}/activations/{environment}` | La desactiva ahí (`404` si no estaba activada). `lesson:approve` |

## Calidad de los modelos (ADR-025) {#model-quality-adr-025}

Las puntuaciones proceden del leaderboard de texto de Arena y se emparejan con el catálogo de precios por nombre. Consulta [Precios y calidad de los modelos](/es/platform/model-pricing). Las decisiones pertenecen a la organización del experimento.

| Endpoint | Descripción |
|---|---|
| `GET /experiments/{experimentId}/model-quality` | `{ source: { name, board, category, license, url, publishedAt, syncedAt }, items: [{ modelId, modelKey, state, inUse, quality, candidate, candidateCount, via }], counts: { needsReview, pending, inUse } }`. `state` es `matched`, `candidate`, `none` o `no_equivalent`; `quality` es `{ arenaName, elo, ci, rank, votes, origin, stale }` (`origin` es `exact` o `confirmed`); `candidate` es la entrada más cercana por confirmar. `items` contiene solo los modelos que tienen algo que mostrar. `publishedAt` es `null` antes de la primera sincronización. `inUse` son los últimos 30 días de este experimento. `experiment:read` |
| `GET /experiments/{experimentId}/model-usage` | Gasto por modelo en los últimos 30 días y una opción más barata: `{ models: [{ model, modelKey, provider, inputTokens, outputTokens, costUsd, inputPricePerToken, outputPricePerToken, elo, state, alternative }], totals: { costUsd, savingUsd, withoutScore } }`. `alternative` (o `null`) es `{ modelId, provider, inputPricePerToken, outputPricePerToken, elo, costUsd }`: el modelo más barato de un proveedor que ya usas con un Elo como máximo 15 puntos inferior. `costUsd` es `null` para un modelo sin precio. `experiment:read` |
| `GET /experiments/{experimentId}/model-quality/candidates` | `{ items: [{ modelKey, model, inUse, candidates: [{ arenaName, elo, ci, rank, votes, reason }] }] }`: los modelos pendientes de una decisión, primero los que están en uso. Parámetro: `scope` (`in_use`, por defecto, o `all`; `400` en caso contrario). `pricing:manage` |
| `PUT /experiments/{experimentId}/model-quality/matches/{modelKey}` | Decide sobre un modelo (`204`). Cuerpo: `{ decision: "confirm", arenaName }`, `{ decision: "reject", arenaNames }` (de 1 a 50 entradas que Arena liste) o `{ decision: "no_equivalent" }`. `400` indica el campo erróneo, o que el modelo no está en el catálogo o la entrada no está en el leaderboard. Se aplica a toda la organización y queda registrado en el log de auditoría como `model_match.update`. `pricing:manage` |
| `DELETE /experiments/{experimentId}/model-quality/matches/{modelKey}` | Elimina todas las decisiones sobre el modelo y vuelve al resultado automático (`204`, `404` si no había ninguna). `pricing:manage` |
| `GET /model-quality/pending` | `{ total, items: [{ experimentId, modelKey, model, candidateCount }] }`: modelos en uso que esperan una decisión, en los agentes donde tienes `pricing:manage`, para la campana. No se limita a un experimento |

## Protección de datos (ADR-084) {#data-protection-adr-084}

| Endpoint | Descripción |
|---|---|
| `GET /organizations/{organizationId}/risk-policy` | Retención por nivel de riesgo y los agentes de cada uno: `{ organizationId, minDays, maxDays, aiActFloorDays, levels: [{ level, days, minDays, agents }], agents: [{ experimentId, name, serviceName, level, effectiveDays, intendedPurpose, classifiedBy, classifiedAt }] }`. `level` es `high`, `limited`, `minimal` o `unclassified` (`null` para un agente sin nivel). `retention:manage` o `governance:read` |
| `PUT /organizations/{organizationId}/risk-policy/{level}` | `{ days, confirmLowering? }` fija el periodo de un nivel. `422` si `days` no es un número entero de 1 a 365 o, para `high` y `unclassified`, inferior a 180. Reducir un periodo que tiene agentes responde `409` con `{ preview: { level, previousDays, days, agents, spans } }` hasta que lo repitas con `confirmLowering: true`. `retention:manage` (`org_admin`). Sustituye el valor por defecto de la organización y el periodo por experimento de versiones anteriores |
| `GET /organizations/{organizationId}/risk-policy/{level}/preview?days=` | Qué haría un cambio, sin hacerlo: `{ level, previousDays, days, lowering, agents, spans }` (`spans` es `null` si no se pudo contar). `retention:manage` |
| `GET /organizations/{organizationId}/audit` | Log de auditoría, lo más reciente primero: `{ items: [{ id, at, experimentId, actorUserId, actorLabel, action, targetType, targetId, metadata }], nextCursor }`. Parámetros: `action` (`trace.view`, `conversation.view`, `data.export`, `retention.update`, `retention.purge`, `risk.classify`, `member.add`, `apikey.create`, `apikey.revoke`, `alert.create`, `alert.update`, `alert.delete`, `budget.update`, `budget.delete`, `model_match.update`, `partnership.create`, `partnership.revoke`, `partner_grant.create`, `partner_grant.revoke`, `partner.access` y las acciones de acceso, gobernanza, borrado y exportación listadas en [El log de auditoría](/es/platform/data-protection#the-audit-log), como `scim_user.delete`, `connection.decide`, `dataset.delete` o `export.completed`), `experimentId`, `actorUserId`, `from`, `to`, `limit` (de 1 a 200, 50 por defecto) y `cursor`. Solo identificadores, nunca contenido. `audit:read` (`org_admin`) |
| `GET /organizations/{organizationId}/audit/export` | Transmite el log de auditoría como JSON Lines, lo más antiguo primero. Parámetros: `from` y `to` (ISO 8601, ambos obligatorios, como máximo 31 días; `to` es exclusivo). Se registra antes del primer byte; la cabecera `X-Export-Id` lo identifica. `dryRun=1` devuelve `{ rows, maxRows }`. `audit:read` |
| `GET /organizations/{organizationId}/audit/export/{exportId}/manifest` | `{ exportId, kind, from, to, records, sha256, exportedBy, exportedAt, completedAt }` de una exportación terminada, del log o de datos. `404` si no terminó. `audit:read` |
| `GET /experiments/{experimentId}/export/{exportId}/manifest` | Lo mismo para una exportación de datos de ese experimento (su id está en `X-Export-Id`). `data:export` |
| `GET /experiments/{experimentId}/export` | Transmite los datos del experimento como JSON Lines (`application/x-ndjson`, un registro por línea, sin orden garantizado). Parámetros: `kind` (`traces`, `annotations`, `feedback` o `scores`), `from` y `to` (ISO 8601, ambos obligatorios, como máximo 31 días; `to` es exclusivo). `400` si la petición no es válida, `413` por encima de 2,000,000 registros. La exportación se registra en el log de auditoría **antes** del primer byte; si no se puede registrar, no se exporta nada. Con `dryRun=1` solo valida y devuelve `{ rows, maxRows }`, sin registrar nada. `data:export` (`technical`) |

## SCIM 2.0 {#scim-2-0}

Para tu proveedor de identidad, bajo `/api/scim/v2`, autenticado con `Authorization: Bearer <scim token>` (un token pertenece a una organización). Content type `application/scim+json`. Consulta [Tu proveedor de identidad](/es/platform/access-control#your-identity-provider-entra-id-okta-sailpoint).

| Endpoint | Descripción |
|---|---|
| `GET /ServiceProviderConfig` | Qué soporta este servidor |
| `GET, POST /Users` | Lista (`?filter=userName eq "x"`, `startIndex`, `count`) / crea. `userName` es el email de inicio de sesión. `409` si ya existe |
| `GET, PUT, PATCH, DELETE /Users/{id}` | PATCH `active: false` (también como `"False"`) quita los roles que dio SCIM; DELETE elimina el usuario y esos roles |
| `GET, POST /Groups` | Lista (`?filter=displayName eq "x"`) / crea con `members` |
| `GET, PUT, PATCH, DELETE /Groups/{id}` | PATCH `add`, `remove` (también `members[value eq "id"]`) y `replace` de miembros |

## Acceso de partners (consultoras) {#partner-access-consultancies}

| Endpoint | Descripción |
|---|---|
| `GET /organizations/{id}/partnerships` | Consultoras con acceso a la organización y las personas autorizadas, con su rol. Solo `org_admin` |
| `POST /organizations/{id}/partnerships` | `{ partnerOrganizationId }`: inicia la relación. Por sí sola no concede nada |
| `DELETE /organizations/{id}/partnerships/{partnershipId}` | La termina; todas las concesiones dejan de funcionar de inmediato |
| `POST /organizations/{id}/partnerships/{partnershipId}/grants` | `{ email, role, experimentId }`: da a un miembro de la organización partner un rol de experimento en toda la organización (`experimentId: null`) o en un experimento. Repetir persona y alcance cambia el rol |
| `DELETE /organizations/{id}/partnerships/{partnershipId}/grants/{grantId}` | Retira el acceso a una persona |
| `GET /partner/clients` | Para las personas de la consultora: los clientes que les han dado acceso, con experimentos y rol. Solo metadatos |


## Ingesta y salud {#ingest-and-health}

| Endpoint | Descripción |
|---|---|
| `POST /ingest/v1/traces` | Gateway OTLP/HTTP (protobuf o JSON, sin comprimir o gzip); requiere una API key de agente (consulta [Autenticación](/es/library/authentication)). Cada resource debe llevar el `service.name` del experimento de la key; si no, `403`; `400` si el cuerpo no es OTLP, `413` por encima de 16 MiB (64 MiB ya descomprimido), `415` para una codificación distinta de gzip, y `429` con `Retry-After` por encima de 600 peticiones por minuto por experimento o tras 30 keys no válidas por minuto desde un mismo origen |
| `GET /health`, `GET /health/ready` | Liveness / readiness |

Cada elemento de un dataset lleva `origin`: `{ kind: "real", traceId }`, `{ kind: "synthetic", model }` o `{ kind: "manual" }`. Lo fija el servidor; los `metadata.promotedFrom` y `metadata.generatedFrom` que envíe un cliente se ignoran.
