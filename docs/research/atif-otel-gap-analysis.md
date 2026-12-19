# ATIF v2.0 → OpenTelemetry: análisis de huecos

Fase 1 de la propuesta de investigación «Agent Trajectory Observability with OpenTelemetry». Pregunta: ¿qué de ATIF v2.0 se
puede representar con OpenTelemetry (OTel) y qué guarda hoy MemTrace? Es investigación: no cambia código ni roadmap.

Tarea: `tasks/T-20261219-atif-otel-gap.md`. Fuera de alcance por decisión de Marta: forks, rewinds y compactación de contexto
(las filas relacionadas se listan en la sección 5, sin analizar).

## 1. Fuentes y límites de la lectura

Leídas el 2026-12-19:

- Anuncio: <https://opensource.googleblog.com/2026/12/one-open-format-for-ai-agent-trajectories-why-were-building-atif-v2-0-with-harbor.html> (no contiene el esquema).
- Especificación: <https://atif.harborframework.com/spec/v2.0.md> (estado «Final», 2026-12-18; leída casi entera).
- JSON Schema normativo: `atif-record.schema.json` y `common-defs.schema.json` en <https://github.com/harbor-framework/atif> (`spec/v2.0/schema/`), leídos completos.
- Acciones canónicas: `spec/v2.0/references/canonical-actions.md` (leído completo).

**No leído** (afecta a las filas marcadas con ⚠): `canonical-actions.schema.json`, `atif.proto`, `warehouse.sql`, `projections.md`, las
fixtures de ejemplo, la cabecera de la regla R9 y las «Action invariants» desde la 4.

**Sin verificar contra OTel:** los estados **C** de la matriz se basan en los nombres `gen_ai.*` que ya usa el SDK de MemTrace
(`sdk/python/memtrace/domain/semconv.py`), no en la especificación de OTel. No he comprobado su estado actual (estable,
en desarrollo o experimental) en <https://opentelemetry.io/docs/specs/semconv/gen-ai/>. Es el primer paso pendiente.

## 2. Cómo es ATIF, en corto

Un fichero NDJSON; cada línea es un registro (`meta`, `session`, `trajectory`, `step`, `event`, `extension`).
Hay dos tipos de documento: `events` (flujo en bruto, con orden por `prev`/`seq`/`response_id`) y `trajectories`
(consolidado, con `step_id` 1..N contiguo). Una **trayectoria** contiene **pasos** (`source`: system, user o agent) y cada paso
puede tener **acciones** (llamadas a herramientas, con su salida) y **contenido** por partes (texto, razonamiento, imagen…).

## 3. Matriz

Estado: **N** nativo en OTel · **C** convención existente (`gen_ai.*`) · **P** convención propia nueva ·
**X** payload fuera de banda · **L** con pérdida o sin correspondencia clara.
«MemTrace hoy» = lo que guardan el SDK y ClickHouse (`otel_traces`, columna `SpanAttributes` en un mapa).

| Elemento ATIF | Significado | Primitiva OTel | MemTrace hoy | Estado | Hueco |
|---|---|---|---|---|---|
| `session` (`session_id`, `title`, `tags`) | Agrupa trayectorias | Atributo de span | `gen_ai.conversation.id` (columna `ConversationId`), `memtrace.tags` | C | Sin título de sesión ni registro de sesión propio; se deriva agrupando spans |
| `session.principal` | Quién usa el agente | Atributo | `enduser.id` (columna `UserId`) | C | Cubierto |
| `trajectory` (`trajectory_id`) | Una ejecución del agente | Trace | `TraceId` | N | Una traza = una trayectoria no está fijado; con subagentes, una sesión puede abarcar varias trazas |
| `trajectory.agent` (`name`, `version`, `role`) | Qué agente | Resource / atributos de span | `ServiceName`, `memtrace.framework` | C | Sin versión del agente ni rol; `gen_ai.system_instructions` se trata como contenido (pasa por el hook de redacción) |
| `agent.tools`, `skills`, `mcp_servers`, `subagents` | Catálogo disponible del agente | Atributos del span de agente | Solo el nombre de la herramienta usada (`gen_ai.tool.name`) y `memtrace.mcp_server` | L | El catálogo completo no se registra, solo lo que se llamó |
| `trajectory.environments` (os, cwd, sandbox, vcs) | Entorno de ejecución | Resource attributes | `vcs.ref.head.revision` → `Revision`, sandbox como `container.name`/`container.id` (migración 025) | C | Resto de campos (os, cwd, rama, commit sucio) no están |
| `trajectory.status`, `error` | Estado final | Estado del span (`StatusCode`) | `StatusCode`, `StatusMessage` | N | ATIF tiene vocabulario más rico (`max_steps`, `context_limit`) |
| `trajectory.start_time/end_time` | Rango | Timestamps de span | `Timestamp` + `Duration` | N | Cubierto |
| `trajectory.final_metrics` | Totales | Metric o agregado | Se calcula en consultas (migración 022 y 023) | N | Derivable; no se guarda como registro |
| `step` (`step_id`, `source`) | Un turno | Span (o log) | Un span por operación; sin número de paso | L | **Ver sección 4** |
| `step.agent_name`, `model` | Quién y con qué modelo | Atributos `gen_ai.*` | `gen_ai.request.model`, `gen_ai.response.model`, `gen_ai.provider.name` | C | Parámetros del modelo (`temperature`, `top_p`, `max_tokens`) sí; ventana de contexto y esfuerzo de razonamiento no |
| `step.content` (texto) | Mensajes del turno | Eventos o atributos de contenido | `gen_ai.input.messages`, `gen_ai.output.messages` | C | Se guarda entero como JSON en un atributo, con tope de 16 384 caracteres (`MEMTRACE_MAX_CONTENT_LENGTH`) |
| `content` tipo `reasoning` | Razonamiento del modelo | Contenido de mensajes | No guardado de forma separada | L | Sin campo propio ni `signature` |
| `content` tipo image/audio/video/document | Multimodal | Referencia a artefacto | No | X | No hay almacén de artefactos |
| `step.citations` | Fuentes citadas | Atributo | `memtrace.retriever.documents`/`chunks` (solo recuperación) | L | La traza no registra qué fragmentos usó la respuesta (pendiente en roadmap) |
| `step.stop_reason` | Por qué paró | Atributo | `gen_ai.response.finish_reasons` | C | Vocabulario distinto al de ATIF |
| `step.metrics` (tokens, coste, latencia) | Uso por paso | Atributos y métricas | `gen_ai.usage.input_tokens`, `output_tokens`, `total_tokens`; coste calculado en consulta (`memtrace_span_cost`) | C | Sin tokens de caché ni de razonamiento; coste calculado, no registrado por el agente |
| `step.metrics.retry_count` | Reintentos | Atributo o spans repetidos | No | L | No hay convención para reintentos |
| `step.error` | Error del paso | Estado y evento `exception` | `StatusCode`, `StatusMessage` | N | Cubierto |
| `action` (`action_id`, `name`, `arguments`, `output`) | Llamada a herramienta | Span `execute_tool` | `gen_ai.tool.name`, `gen_ai.tool.call.id`, `…arguments`, `…result` | C | Cubierto; mismo tope de 16 384 caracteres |
| `action.executor`, `environment_name`, `approval` | Dónde corrió y quién aprobó | Atributos | `memtrace.mcp_server` solo | L | Sin aprobación humana ni ejecutor |
| `action.parent_action_id`, subagentes | Jerarquía de acciones | Span padre-hijo | `ParentSpanId` | N | Cubierto por jerarquía de spans |
| `action.canonical` (28 tipos) ⚠ | Clasificación de la acción (`file_read`, `shell_command`…) | Atributo | `memtrace.step_type` (tipos propios) | L | Dos vocabularios distintos; habría que mapear |
| `modified_fields` (`truncation`, `redactions`) | Qué se recortó o tapó | Atributo | Redacción PII con Presidio (`domain/redaction.py`) y tope de longitud; no se registra qué se tapó | L | Se pierde el rastro de que hubo redacción |
| `BlobReference` (`digest`, `uri`) | Payloads grandes por referencia | Atributo con URI y hash | No | X | No hay almacén externo de blobs |
| `extensions` | Campos propios por espacio de nombres | Atributos con prefijo | Prefijo `memtrace.*` | N | Cubierto |
| `meta.schema_version` | Versión del formato | Atributo del Resource | No | P | Convenciones propias sin versionar |

## 4. Orden lógico de los pasos

**Cómo lo hace ATIF.** En el documento consolidado, `step_id` es un entero 1..N contiguo dentro de cada trayectoria. En el flujo
de eventos, el orden lo da la cadena `prev` (cada evento sigue al anterior), `seq` es opcional y no decreciente, y los eventos con el
mismo `response_id` se pliegan en el mismo paso. Un mensaje de usuario o de sistema cierra el paso abierto del agente.

**Cómo lo hace MemTrace hoy.** No hay número de paso. El orden sale de `Timestamp` (`ORDER BY Timestamp ASC` en
`clickhouse-trace-repository.ts`) y de la jerarquía `ParentSpanId`. El único marcador de tipo es `memtrace.step_type`.

**Qué se pierde.**
- Dos spans con el mismo instante (o relojes distintos entre procesos) quedan sin orden estable.
- Un «paso» de ATIF (un turno del modelo con sus llamadas a herramientas) no tiene un span que lo represente: hay que reconstruirlo
  agrupando por `gen_ai.response.id`, que MemTrace guarda como atributo pero no usa para ordenar.
- Los spans llegan por lotes y terminan en orden distinto al de ejecución; el orden de llegada a ClickHouse no sirve.

**Opción a evaluar (no decidida).** Un atributo de secuencia por sesión (`agent.step.index`, entero creciente asignado por el SDK) más
`gen_ai.response.id` para plegar fragmentos del mismo turno. Es el equivalente a `step_id` + `response_id` de ATIF. Habría que probar
la asignación con ejecución paralela y subagentes, donde un contador único por proceso no basta.

## 5. Lo que se deja fuera a propósito

`parent_trajectory_id` y `parent_reason` (fork, rewind, retry como linaje), `branch`, y `compaction` (`CompactionInfo`). Se retomarán
cuando se decida cubrirlos; los reintentos a nivel de span (`retry_count`) sí están en la matriz.

## 6. Huecos priorizados

1. **Orden explícito de pasos** (índice por sesión, y qué es un «paso»): es lo que decide si se puede reconstruir una trayectoria.
2. **Payloads grandes y multimodales** (sin almacén externo, tope de 16 384 caracteres que recorta el contenido).
3. **Registro de redacción y truncado** (hoy se tapa o recorta sin dejar rastro).
4. **Catálogo del agente** (herramientas, skills, servidores MCP disponibles) y versión del agente.
5. **Tokens de caché y de razonamiento**, y contenido de razonamiento por separado.
6. **Vocabulario de `stop_reason` y de tipos de acción** frente al de ATIF.
7. **Versionado de las convenciones propias** (`memtrace.*`).
8. **Durabilidad de extremo a extremo**: el pipeline ya tiene cola persistente y Kafka (ADR-098), pero no hay detección de pérdidas ni
   duplicados por sesión; se deduplican spans (ADR-099), no pasos.

## 7. Siguiente paso sugerido

Verificar el estado actual de las convenciones `gen_ai.*` en OTel para confirmar los estados **C** y decidir, solo
con eso, si el hueco 1 pide un ADR (modelo de datos y contrato público del SDK).
