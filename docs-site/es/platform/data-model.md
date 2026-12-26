# Modelo de datos

Referencia técnica de cómo almacena MemTrace sus datos. Los datos de identidad, flujo de trabajo y evaluación viven en **PostgreSQL**; los traces, las puntuaciones y las etiquetas humanas viven en **ClickHouse**. Los dos motores no comparten transacciones, así que las columnas que apuntan de uno a otro contienen un id que resuelve la aplicación (marcadas como **REF** más abajo).

Haz clic en una tabla para ver qué es, por qué existe, cómo se relaciona con las demás y qué significan sus estados.

<ClientOnly>
  <DataModelDiagram />
</ClientOnly>

## La historia, de principio a fin {#the-story-end-to-end}

### 1. Quién entra y qué ve {#_1-who-gets-in-and-what-they-see}

Todo empieza con una **persona** (`users`) que inicia sesión. Puede pertenecer a una **organización** (`organizations`), que agrupa los proyectos de una empresa o equipo, y tener acceso a uno o varios **experimentos** (`experiments`), que son los agentes: cada uno es el espacio de trabajo de un agente y también su ficha en el [catálogo de asistentes](./assistants) (la descripción, el responsable, el equipo y el ciclo de vida viven en el propio experimento).

Hay dos niveles de roles, y los dos existen por una razón (ver la pregunta 1 más abajo). Lo que puede hacer cada rol no está escrito en el código: un **rol** (`roles`) es un conjunto de **permisos** (`role_permissions`) guardado como datos. Consulta [Roles y permisos](./roles-and-permissions).

Los roles se pueden asignar a mano o venir del proveedor de identidad de la empresa (Entra ID, Okta, SailPoint): a través de los grupos del token de inicio de sesión, o mediante SCIM.

### 2. El agente se conecta {#_2-the-agent-connects}

Cada experimento tiene sus **API keys** (`api_keys`). El agente envía sus traces con una de ellas, y así sabe MemTrace a qué experimento pertenecen. En ClickHouse el experimento se identifica por su `service_name`, que aparece como `ServiceName` en todas las tablas de datos. Es la clave de tenant: lo que escribe un experimento nunca se mezcla con lo de otro.

### 3. Llegan los traces {#_3-traces-arrive}

Cada operación del agente (una llamada a un modelo, una tool o un retriever) es un **span**. Los spans se guardan en `otel_traces` y se agrupan por `TraceId` en un **trace** completo. Los traces caducan a los 30 días por defecto (configurable, consulta [Protección de datos](/es/platform/data-protection#how-long-traces-are-kept)). A partir de los spans se calculan la latencia, los tokens y el coste.

### 4. Revisar lo que ha llegado {#_4-reviewing-what-arrived}

Mirar los traces a ojo no escala. Para revisarlos en serie hay cinco piezas:

- **Rúbrica** (`score_configs`): define qué se puntúa y cómo. Por ejemplo, *corrección* como sí/no, o *tono* como un número del 1 al 5. Su descripción es la guía para quien etiqueta.
- **Cola** (`annotation_queues`): un lote de cosas que revisar, con las rúbricas que se aplican y las instrucciones.
- **Elementos y revisiones** (`annotation_queue_items` y `annotation_queue_claims`): cada trace de la cola es un elemento, y cada persona que lo revisa tiene su propia revisión.
- **Revisores** (`annotation_queue_reviewers`): quién puede anotar en cada cola. Es una lista explícita, no "cualquier miembro".
- **Decisión técnica** (`annotation_queue_resolutions`): cuando los revisores no coinciden, el perfil técnico fija el valor final de cada criterio y, opcionalmente, la respuesta correcta. Es una capa aparte: las etiquetas de los revisores nunca se tocan.

Cuando alguien revisa, su respuesta se guarda como una **anotación** en ClickHouse (`annotations`). El detalle de cada respuesta vive ahí; PostgreSQL solo lleva el flujo de trabajo.

Los 👍/👎 que dan los **usuarios finales** a una respuesta son otra cosa: se guardan en ClickHouse como **feedback de usuarios** (`user_feedback`), ligados al trace de la respuesta, y no tienen detrás ni rúbrica ni usuario de MemTrace.

### 5. Convertir lo revisado en un dataset {#_5-turning-what-was-reviewed-into-a-dataset}

Un **dataset** (`datasets`) es un conjunto de ejemplos para evaluar el agente: una entrada y, opcionalmente, la salida esperada. Cada vez que lo editas se crea una **versión** nueva (`dataset_versions`), y los ejemplos viven dentro de esa versión (`dataset_items`). Una versión antigua nunca cambia.

Un trace revisado se puede promocionar a un dataset. Si la anotación dice que la respuesta era mala, escribes la respuesta correcta y pasa a ser un ejemplo. Solo lo hace el perfil técnico, y solo con las filas sin desacuerdos abiertos.

### 6. Evaluar una versión {#_6-evaluating-a-version}

Ejecutas tu agente contra una versión del dataset. Cada ejecución es un **run** (`dataset_runs`), que recuerda la versión exacta que usó. Cada elemento produce resultados en `eval_items`, y cada evaluador produce una puntuación en `eval_scores`. Al final se guarda un resumen por evaluador en `eval_run_summaries`.

### 7. Comprobar si el juez LLM es fiable {#_7-checking-whether-the-llm-judge-is-reliable}

Un juez LLM puntúa sin supervisión. Para saber si acierta, se compara con personas. Si el juez y las personas usan la misma rúbrica (mismo `name` y mismo tipo), sus puntuaciones son comparables. Se envía a una cola una muestra aleatoria de un run y se mide la concordancia.

## Preguntas frecuentes {#frequently-asked-questions}

### 1. ¿Por qué hay membresías tanto a nivel de organización como de experimento? {#_1-why-are-there-memberships-at-both-organization-and-experiment-level}

Porque responden a preguntas distintas.

La **organización** (`org_memberships`, rol `org_admin`) gestiona *personas, experimentos y keys* de toda la organización: crea experimentos, invita a cualquiera con el rol adecuado, y ve y revoca todas las API keys. **No lee traces ni datos**: para trabajar en un experimento necesita además un rol en él.

El **experimento** (`experiment_memberships`, roles `technical` y `business`) limita el acceso a un proyecto y decide qué hace la persona dentro de él. Alguien de un equipo ve solo su agente, no los demás.

Si solo existiera el nivel de organización, todo el mundo vería todos los experimentos de la empresa. Si solo existiera el nivel de experimento, cada proyecto nuevo exigiría añadir a sus responsables uno a uno. Con los dos puedes delegar por equipos sin dar acceso a todo.

Los permisos efectivos de una persona en un experimento son la unión de los de su rol de organización y su rol de experimento.

### 2. ¿Por qué existe `pending_invitations`? {#_2-why-pending-invitations}

Porque el usuario no existe hasta que inicia sesión por primera vez. Si invitas a alguien que todavía no tiene cuenta, la invitación se guarda por email y se aplica cuando esa persona inicia sesión por primera vez. Después se borra.

### 3. ¿Qué diferencia hay entre un *elemento* de una cola y una *revisión*? {#_3-what-is-the-difference-between-a-queue-item-and-a-review}

El **elemento** es lo que hay que revisar (un trace, o un elemento de un run). La **revisión** (`claim`) es una persona trabajando en ese elemento. Un elemento con `required_annotations = 2` necesita dos revisiones completadas.

### 4. ¿Por qué parece redundante el estado `completed` de un elemento? {#_4-why-does-an-item-s-completed-state-look-redundant}

Porque se puede calcular a partir de las revisiones. Se guarda como caché para no recalcularlo en cada consulta. Solo `skipped` lo decide una persona: es la única transición manual.

### 5. ¿Qué diferencia hay entre `annotations` y `eval_scores`? {#_5-what-is-the-difference-between-annotations-and-eval-scores}

Quién puntúa. `annotations` son personas. `eval_scores` son evaluadores automáticos (código o un juez LLM). Se comparan porque usan el mismo nombre de rúbrica.

### 6. ¿Qué es `origin_item_id`? {#_6-what-is-origin-item-id}

Cada versión de un dataset copia sus elementos como filas nuevas, así que el `id` cambia en cada versión. `origin_item_id` es el id de la fila original y se conserva en todas las copias. Así se sabe que un elemento es "el mismo" en dos versiones y se ve qué cambió.

### 7. ¿Por qué un borrado deja rastro? {#_7-why-does-a-deletion-leave-a-trace}

Un elemento borrado no desaparece: se copia a la versión nueva con `deleted_at` y `deleted_by`. Así el historial muestra quién lo quitó y cuándo.

### 8. ¿Por qué `dataset_runs` tiene tanto `dataset_id` como `dataset_version_id`? {#_8-why-does-dataset-runs-have-both-dataset-id-and-dataset-version-id}

La versión es lo que importa para reproducir un run. `dataset_id` permite listar los runs de un dataset sin pasar por sus versiones.

### 9. ¿Por qué no se borra una anotación retirada? {#_9-why-is-a-retracted-annotation-not-deleted}

ClickHouse no borra filas de forma barata ni inmediata. En su lugar se escribe una fila nueva con `IsDeleted = 1`, y las lecturas la ignoran.

### 10. ¿Por qué ClickHouse no tiene claves foráneas hacia PostgreSQL? {#_10-why-does-clickhouse-have-no-foreign-keys-to-postgresql}

Son dos motores sin transacciones compartidas. Columnas como `ConfigId` o `AnnotatorId` contienen un id que resuelve la aplicación. Lo mismo ocurre con `TraceId` en `eval_items`: el elemento puede llegar antes que su trace, así que la unión se hace en el momento de la consulta.

### 11. ¿Por qué `custom_metrics` no guarda datos? {#_11-why-does-custom-metrics-store-no-data}

Solo guarda la definición del gráfico (qué medir y cómo agrupar). Los datos se calculan desde ClickHouse cada vez.

### 12. ¿Por qué los roles están en tablas y no en el código? {#_12-why-are-roles-in-tables-and-not-in-code}

Para que añadir un perfil signifique añadir filas, no tocar rutas. El código solo pregunta "¿tiene esta persona el permiso `queue:curate`?". `roles` lista los roles y `role_permissions` los permisos de cada uno. Las membresías (`org_memberships`, `experiment_memberships`) y las invitaciones apuntan a un rol por su nombre. La instalación trae tres: `org_admin`, `technical` y `business`.

### 13. ¿Cómo se conecta con el proveedor de identidad de la empresa? {#_13-how-does-it-connect-to-the-company-s-identity-provider}

De dos formas que pueden convivir. Las dos terminan en una única reconciliación que deja las membresías externas de la persona exactamente como dicen las asignaciones.

**Grupos del token.** `external_mappings` dice qué grupo da qué rol (en un experimento, o en toda la organización cuando `experiment_id` está vacío). Al iniciar sesión se leen los grupos del token; `organization_idp_settings` guarda el nombre del claim que los lleva.

**SCIM.** El proveedor crea y desactiva personas (`scim_users`) y envía grupos (`scim_groups`, `scim_group_members`) con un token (`scim_tokens`, solo el hash). Desaprovisionar a alguien le quita al instante lo que SCIM le había dado.

Cada membresía tiene una columna `source` (`manual`, `oidc` o `scim`). La reconciliación solo toca las suyas: una membresía manual nunca se sobrescribe ni se elimina, y el último `org_admin` de una organización nunca se elimina.
