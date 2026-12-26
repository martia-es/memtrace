/** Texto en español del diagrama del modelo de datos. La estructura (campos, posiciones, relaciones) está en data-model.json. */
export interface TableText {
  /** one line shown on the table card */
  short: string;
  /** what it is */
  what: string;
  /** why it exists */
  why: string;
  /** how it relates to the rest */
  relations: string[];
  /** states or values worth knowing: [value, meaning] */
  states?: [string, string][];
}

export const TEXT: Record<string, TableText> = {
  users: {
    short: "Persona que inicia sesión",
    what: "Una persona con cuenta en MemTrace.",
    why: "Es donde empiezan los permisos. La cuenta se crea en el primer inicio de sesión.",
    relations: ["Pertenece a organizaciones (org_memberships) y a experimentos (experiment_memberships).", "También puede venir de un proveedor de identidad externo (scim_users).", "Aparece como autor en casi todas las tablas (created_by, added_by…)."],
  },
  organizations: {
    short: "Agrupa experimentos",
    what: "Una empresa o un equipo grande que agrupa experimentos.",
    why: "Te permite gestionar varios proyectos desde un solo sitio: quién gestiona las personas y las claves, y qué proyectos existen.",
    relations: ["Tiene muchos experimentos.", "Las invitaciones a la organización se guardan en pending_invitations.", "Su identidad externa está en external_mappings, organization_idp_settings, scim_tokens, scim_users y scim_groups."],
  },
  org_memberships: {
    short: "Rol en la organización",
    what: "Vínculo persona ↔ organización con un rol de organización.",
    why: "Da control sobre las personas, los experimentos y las claves de toda la organización sin añadir a la persona experimento por experimento. No da acceso a los datos.",
    relations: ["Vincula users con organizations.", "role apunta a roles.", "source indica si lo puso una persona o el proveedor de identidad."],
    states: [
      ["org_admin", "Crea experimentos, invita a cualquiera con el rol adecuado, y ve y revoca todas las API keys. No lee traces ni datos."],
      ["source = manual", "Asignado por una persona. La reconciliación nunca lo toca."],
      ["source = oidc / scim", "Gestionado por el proveedor de identidad: se añade y se quita automáticamente a partir de sus grupos."],
    ],
  },
  experiments: {
    short: "Espacio de trabajo y tenant",
    what: "Un agente o proyecto con sus propios traces, datasets, rúbricas y colas.",
    why: "Es la frontera de los datos: todo lo que se guarda lleva su service_name, así que nunca se mezcla con otro experimento.",
    relations: ["Pertenece a una organización.", "Tiene sus propias API keys, miembros, datasets, rúbricas, colas y gráficos.", "Su service_name es la clave ServiceName en ClickHouse."],
  },
  experiment_memberships: {
    short: "Rol por experimento",
    what: "Vínculo persona ↔ experimento con un rol de experimento.",
    why: "Limita el acceso a un proyecto y decide qué puede hacer la persona dentro de él, para que cada equipo vea solo su agente.",
    relations: ["Vincula users con experiments.", "role apunta a roles.", "source indica si lo puso una persona o el proveedor de identidad."],
    states: [
      ["technical", "Todo el dashboard, incluido el trace técnico, más lo que da forma a la revisión: colas, rúbricas, resultados, datasets y su propia API key."],
      ["business", "Todo el dashboard en solo lectura (métricas, costes, evaluaciones automáticas), con los traces mostrados como conversación. Etiqueta en las colas que revisa."],
      ["source = manual", "Asignado por una persona. La reconciliación nunca lo toca."],
      ["source = oidc / scim", "Gestionado por el proveedor de identidad."],
    ],
  },
  api_keys: {
    short: "Credencial de agente (hash)",
    what: "Credencial que usa un agente para enviar traces a un experimento.",
    why: "Autentica la ingesta sin cuentas personales. Solo se guarda el hash: la clave en claro se muestra una vez.",
    relations: ["Pertenece a un experimento.", "key_prefix te permite reconocerla en la interfaz."],
    states: [
      ["active", "revoked_at está vacío: el agente puede enviar traces."],
      ["revoked", "revoked_at tiene una fecha: la clave está desactivada. La fila se conserva como historial."],
    ],
  },
  pending_invitations: {
    short: "Invitación antes del primer acceso",
    what: "Invitación a una persona que todavía no tiene cuenta.",
    why: "Auth.js no crea el usuario hasta el primer inicio de sesión, así que la invitación se guarda por correo y se aplica entonces.",
    relations: ["Apunta a una organización (rol org_admin) o a un experimento (technical o business).", "role apunta a roles."],
  },
  roles: {
    short: "Catálogo de roles",
    what: "El catálogo de roles: org_admin, technical, business y los que añadas.",
    why: "Hace que un rol sea un dato y no código. Añadir un perfil es añadir filas.",
    relations: ["Sus permisos están en role_permissions.", "Las pertenencias, las invitaciones y las asignaciones externas apuntan a un rol por su nombre."],
    states: [
      ["organization", "Se puede asignar en una organización."],
      ["experiment", "Se puede asignar en un experimento."],
      ["builtin", "Roles que vienen con la instalación."],
    ],
  },
  role_permissions: {
    short: "Permisos de cada rol",
    what: "Un permiso concedido a un rol, por ejemplo technical → queue:curate.",
    why: "Es lo único que consulta el código para decidir si permite algo. El catálogo está en la página Roles y permisos.",
    relations: ["Pertenece a un rol."],
  },
  external_mappings: {
    short: "Grupo externo → rol",
    what: "Qué grupo del proveedor de identidad da qué rol.",
    why: "Permite a una empresa gestionar quién hace qué desde su propio Entra ID, Okta o SailPoint. Si experiment_id está vacío, el rol se aplica a toda la organización.",
    relations: ["Pertenece a una organización y, opcionalmente, a un experimento.", "role apunta a roles.", "La usan el inicio de sesión (grupos del token) y SCIM (grupos enviados)."],
  },
  organization_idp_settings: {
    short: "Claim de grupos de la organización",
    what: "El nombre del claim del token que lleva los grupos en esta organización.",
    why: "Entra suele usar groups o roles; otros proveedores usan otro nombre. Si no hay fila, se usa groups.",
    relations: ["Una fila por organización."],
  },
  scim_tokens: {
    short: "Credencial SCIM (hash)",
    what: "Credencial que usa el proveedor de identidad para hablar SCIM con una organización.",
    why: "Autentica la sincronización sin cuentas personales. Solo se guarda el hash: el texto en claro se muestra una vez.",
    relations: ["Pertenece a una organización: solo ve esa organización."],
    states: [
      ["active", "revoked_at está vacío."],
      ["revoked", "revoked_at tiene una fecha: el proveedor ya no puede sincronizar."],
    ],
  },
  scim_users: {
    short: "Persona enviada por SCIM",
    what: "Una persona tal como la conoce el proveedor de identidad.",
    why: "Permite dar de alta y de baja sin esperar al primer inicio de sesión. user_name debe ser el correo con el que la persona inicia sesión; así se vincula con su cuenta, ahora o en el primer acceso.",
    relations: ["Pertenece a una organización.", "user_id apunta a users cuando ya existe la cuenta.", "Pertenece a grupos (scim_group_members)."],
    states: [
      ["active", "El proveedor la tiene activa: conserva los roles que le dan sus grupos."],
      ["inactive", "active = false: pierde de inmediato todo lo que SCIM le había dado."],
    ],
  },
  scim_groups: {
    short: "Grupo enviado por SCIM",
    what: "Un grupo tal como lo conoce el proveedor de identidad.",
    why: "Su display_name o external_id se compara con los grupos de external_mappings para saber qué rol se aplica.",
    relations: ["Pertenece a una organización.", "Tiene miembros (scim_group_members)."],
  },
  scim_group_members: {
    short: "Quién está en cada grupo SCIM",
    what: "Quién pertenece a cada grupo SCIM.",
    why: "Cuando alguien entra o sale de un grupo, su acceso se recalcula al momento.",
    relations: ["Vincula scim_groups con scim_users."],
  },
  custom_metrics: {
    short: "Gráfico guardado sobre spans",
    what: "Un gráfico guardado sobre los spans de un experimento.",
    why: "Solo guarda la definición (qué medir, filtros, agrupación). Los datos se calculan desde ClickHouse al abrirlo.",
    relations: ["Pertenece a un experimento.", "Puede aparecer en varios informes."],
  },
  metric_reports: {
    short: "Informe con varios gráficos",
    what: "Un panel con varios gráficos colocados en una cuadrícula.",
    why: "Agrupa gráficos en una sola vista. El gráfico no se duplica: el informe solo guarda dónde y con qué tamaño aparece.",
    relations: ["Contiene metric_report_charts."],
  },
  metric_report_charts: {
    short: "Posición en cuadrícula de 12 columnas",
    what: "Colocación de un gráfico dentro de un informe.",
    why: "Separa la definición del gráfico (custom_metrics) de su posición, así un cambio en el gráfico se ve en todos los informes que lo usan.",
    relations: ["Vincula metric_reports con custom_metrics."],
  },
  datasets: {
    short: "Conjunto de ejemplos con nombre",
    what: "Un conjunto de ejemplos con nombre para evaluar el agente.",
    why: "Es el contenedor estable. Su contenido cambia en versiones, pero el nombre y el identificador se mantienen.",
    relations: ["Tiene muchas versiones.", "Puede tener runs de evaluación."],
  },
  dataset_versions: {
    short: "Snapshot inmutable, semver",
    what: "Un snapshot inmutable de los ejemplos de un dataset.",
    why: "Hace reproducibles las evaluaciones: un run siempre apunta a una versión que no cambia. Editar no sobrescribe, crea otra versión.",
    relations: ["Contiene dataset_items.", "Un dataset_run apunta a una versión concreta."],
    states: [
      ["major +1", "Se ha añadido o borrado un elemento."],
      ["minor +1", "Solo se ha editado el contenido de elementos existentes."],
    ],
  },
  dataset_items: {
    short: "Ejemplo dentro de una versión",
    what: "Un ejemplo dentro de una versión: una entrada y, si se conoce, la salida esperada.",
    why: "Son las filas del snapshot. origin_item_id mantiene la identidad entre versiones, y el borrado queda registrado (deleted_at, deleted_by).",
    relations: ["Pertenece a una versión.", "Si viene de un trace, metadata.promotedFrom indica cuál."],
  },
  dataset_runs: {
    short: "Ejecución contra una versión",
    what: "Una ejecución de una evaluación contra una versión de un dataset.",
    why: "Ata el resultado a la versión exacta usada, para poder comparar y repetir runs. Los elementos llegan por lotes mientras se ejecuta.",
    relations: ["Apunta a una versión y a un dataset.", "Sus elementos y puntuaciones están en ClickHouse (eval_items, eval_scores).", "Las colas de revisión pueden apuntar a sus elementos."],
    states: [
      ["running", "Sigue recibiendo elementos, o el proceso se interrumpió a medias. Puede quedarse así."],
      ["completed", "Han llegado todos los elementos. El resumen ya está calculado."],
    ],
  },
  score_configs: {
    short: "Rúbrica: qué se puntúa y cómo",
    what: "La rúbrica del experimento: qué se puntúa y cómo.",
    why: "Da a las puntuaciones un significado común. Un humano y un juez con el mismo nombre y tipo son comparables. Su tipo no cambia una vez creada.",
    relations: ["Se usa en colas (annotation_queue_configs), en anotaciones (ConfigId) y en resoluciones (annotation_queue_resolutions)."],
    states: [
      ["numeric", "Un número entre el mínimo y el máximo."],
      ["boolean", "Sí o no."],
      ["categorical", "Una de varias categorías definidas."],
      ["active", "archived_at está vacío: se puede usar en colas nuevas."],
      ["archived", "Ya no se usa en colas nuevas. Su nombre queda libre. Las anotaciones antiguas siguen haciendo referencia a ella."],
    ],
  },
  annotation_queues: {
    short: "Lote de revisión",
    what: "Un lote de trabajo: qué revisar, con qué rúbricas e instrucciones.",
    why: "Organiza la revisión para que nada se repita ni se olvide, y permite pedir varias revisiones por elemento.",
    relations: ["Tiene rúbricas (annotation_queue_configs), elementos y revisores (annotation_queue_reviewers)."],
    states: [["required_annotations", "Número de revisiones completas que necesita cada elemento (de 1 a 10)."]],
  },
  annotation_queue_configs: {
    short: "Rúbrica de la cola",
    what: "Las rúbricas que aplica una cola, en orden.",
    why: "Una cola puede pedir varias puntuaciones. required indica si hay que rellenar la rúbrica para completar el elemento.",
    relations: ["Vincula annotation_queues con score_configs."],
  },
  annotation_queue_items: {
    short: "Qué revisar (solo ids)",
    what: "Un objeto concreto que revisar dentro de una cola: un trace o un elemento de un run.",
    why: "Guarda solo el id, no el contenido, así la cola es ligera y el trace se queda en ClickHouse. population explica cómo llegó ahí (a mano, por filtro o por muestra aleatoria).",
    relations: ["Pertenece a una cola.", "Tiene revisiones (claims).", "trace_id apunta a un trace en ClickHouse."],
    states: [
      ["pending", "Todavía no tiene todas las revisiones necesarias."],
      ["completed", "Tiene las revisiones necesarias. Es una caché: la calcula la aplicación."],
      ["skipped", "Un perfil technical lo marcó como no revisable. Es la única transición manual."],
    ],
  },
  annotation_queue_claims: {
    short: "Una revisión por persona y elemento",
    what: "La revisión que hace una persona de un elemento.",
    why: "Permite que dos personas revisen el mismo elemento sin pisarse, y cuenta cuántas revisiones hay.",
    relations: ["Vincula un elemento con una persona."],
    states: [
      ["in progress", "claimed_at tiene valor, sin completed_at ni skipped_at."],
      ["completed", "completed_at tiene valor: la persona envió su respuesta."],
      ["skipped", "skipped_at tiene valor: la persona decidió no revisarlo."],
    ],
  },
  annotation_queue_reviewers: {
    short: "Quién puede anotar en la cola",
    what: "Las personas que pueden anotar en una cola.",
    why: "Una cola indica quién puede anotar, no solo cuántas personas hacen falta. Ser miembro del experimento no basta. Solo se puede elegir a miembros del experimento.",
    relations: ["Vincula annotation_queues con users.", "El número de revisores no puede ser menor que required_annotations."],
  },
  annotation_queue_resolutions: {
    short: "Decisión técnica por criterio",
    what: "La decisión del perfil technical sobre un criterio de un elemento, cuando hay que fijar un valor final.",
    why: "Las etiquetas de los revisores están en ClickHouse y no se tocan: esta es una capa aparte, atribuida a quien resuelve. Aquí se guarda también la respuesta correcta que se usa al promover el elemento a un dataset.",
    relations: ["Vincula un elemento con una rúbrica (score_configs).", "resolved_by apunta a quién decidió."],
  },
  otel_traces: {
    short: "Spans de OpenTelemetry · TTL 30 d",
    what: "Cada span del agente: una llamada a un modelo, una herramienta o un retriever.",
    why: "Es la fuente de verdad de lo que hizo el agente. La latencia, los tokens y el coste se calculan desde aquí. Caduca a los 30 días.",
    relations: ["Varios spans con el mismo TraceId forman un trace.", "Las revisiones y los elementos de evaluación apuntan a TraceId."],
  },
  otel_traces_trace_id_ts: {
    short: "Vista materializada de rangos",
    what: "Índice auxiliar: inicio y fin de cada trace.",
    why: "Permite localizar un trace sin recorrer toda la tabla. Se rellena sola.",
    relations: ["Se alimenta de otel_traces."],
  },
  model_pricing: {
    short: "Precio por token (LiteLLM)",
    what: "Precio por token de cada modelo.",
    why: "Convierte tokens en coste. Es una tabla de referencia que se actualiza desde LiteLLM; no guarda traces.",
    relations: ["Se usa para calcular el coste de un span, por ModelId."],
  },
  eval_items: {
    short: "Elemento de run · textos TTL 180 d",
    what: "Un elemento de un run: qué entró, qué salió y qué se esperaba.",
    why: "El texto se guarda una sola vez aunque haya varios evaluadores. Los textos caducan a los 180 días; las puntuaciones no.",
    relations: ["Pertenece a un run (DatasetRunId).", "TraceId enlaza con el trace, donde están la latencia y el coste."],
  },
  eval_scores: {
    short: "Puntuación por elemento y evaluador",
    what: "La puntuación de un evaluador en un elemento.",
    why: "Value guarda el texto tal cual; ValueNum el número, para poder hacer medias. JudgeModel y JudgePromptHash indican qué juez lo puntuó.",
    relations: ["Pertenece a un elemento (DatasetRunId + ItemIndex).", "Comparte Name con annotations.ConfigName para poder comparar juez y humano."],
  },
  eval_run_summaries: {
    short: "Agregado por run y evaluador",
    what: "El resumen de un run para un evaluador: total, media o tasa de aprobado.",
    why: "Permite mostrar tendencias sin recalcular. Se escribe una vez al completarse el run, así un lote reenviado no se cuenta dos veces.",
    relations: ["Agrega los eval_scores de un run."],
  },
  annotations: {
    short: "Etiquetas humanas · sin TTL",
    what: "La etiqueta que pone una persona a un trace, con una rúbrica.",
    why: "Es el dato humano que sirve de referencia. Si alguien cambia su respuesta, se sustituye la anterior. Si la retira, se marca IsDeleted. Nunca caduca.",
    relations: ["ConfigId apunta a score_configs.", "AnnotatorId apunta al usuario.", "TraceId apunta al trace revisado."],
    states: [
      ["current", "IsDeleted = 0: es la respuesta actual de esa persona."],
      ["withdrawn", "IsDeleted = 1: se ha retirado. Las lecturas la ignoran."],
    ],
  },
  user_feedback: {
    short: "👍/👎 del usuario final · sin TTL",
    what: "Un pulgar arriba o abajo que un usuario final dio a una respuesta del agente.",
    why: "Te dice qué opina la gente que usa el agente, junto a lo que opinan los revisores. Si una persona vuelve a votar la misma respuesta, se sustituye su voto; si lo retira, se marca IsDeleted. Nunca caduca.",
    relations: ["TraceId apunta al trace de la respuesta.", "EndUserId es un seudónimo que envía el agente, no un usuario de MemTrace."],
    states: [
      ["current", "IsDeleted = 0: es el voto actual de esa persona."],
      ["withdrawn", "IsDeleted = 1: se ha retirado. Las lecturas lo ignoran."],
    ],
  },
};
