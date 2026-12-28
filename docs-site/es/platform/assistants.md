# Catálogo de asistentes

El catálogo es la vista de gobierno de la IA de una organización: cada agente (uno por experimento) en una tarjeta que dice qué es, quién es su responsable, a qué se conecta, si su API está viva en cada entorno y quién puede llamarla. Solo contiene metadatos, nunca traces.

## Quién lo ve {#who-sees-it}

| Permiso | De dónde viene | Qué permite |
|---|---|---|
| `governance:read` | rol `org_admin` o `governance` en la organización | La entrada **Assistants** del menú, el catálogo y todas las tarjetas |
| `governance:manage` | `org_admin` o `governance` | Editar la tarjeta de cualquier asistente, aprobar o bloquear conexiones y decidir quién puede llamar a cada entorno |
| `assistant:manage` | rol `technical` en el experimento | Mantener la tarjeta, los despliegues y las conexiones declaradas de ese asistente |
| `deploy:run` | rol `technical` en el experimento | Desplegar ese asistente desde MemTrace (saltarse la puerta de evaluación requiere además `governance:manage`) |

El responsable de un asistente no puede aprobar sus propias herramientas ni abrir su propio acceso: esa decisión es de gobierno. El rol `governance` se puede asignar desde tu proveedor de identidad como cualquier otro rol (consulta [Organizaciones y roles](./access-control)).

## El catálogo {#the-catalog}

**Un experimento es un agente.** No hay nada que registrar: cuando creas un experimento, su tarjeta ya está en el catálogo, contigo como responsable, y puedes rellenar su descripción directamente en el formulario de creación. El catálogo es simplemente la lista de los experimentos de la organización. Una tarjeta por experimento, con su estado general (el peor de sus entornos: un agente que solo está en DEV y responde está **Healthy**; uno sin nada desplegado, o retirado, aparece en gris desde la insignia hasta el borde), una caja por entorno (DEV, PRE, PRO por defecto) con el resultado de la última comprobación de salud, las comprobaciones de las últimas 24 horas en barras con el tiempo de actividad, los nombres de sus servidores MCP, cuántos servidores MCP, herramientas y agentes usa, las fotos de perfil de las personas del experimento (primero las técnicas, después las de negocio; iniciales cuando alguien no tiene foto), quién puede llamar a la API de producción y cuántas conexiones esperan revisión. A quién se muestra se elige a mano: son los miembros del experimento (Settings → experiment → Members, con el rol *technical* o *business*), y la página de la tarjeta tiene un enlace **Manage people** para quien pueda gestionar miembros. Las tarjetas con un entorno degradado o caído destacan. Filtra por nombre, descripción, entorno o estado, o muestra solo las que tienen problemas. La página se actualiza sola cada 30 segundos.

Para añadir un agente, crea un experimento en **Settings** (el botón **New agent** del catálogo te lleva allí). Un experimento que todavía no tiene entornos aparece como *Not deployed* hasta que añadas su API.

## La tarjeta de un asistente {#an-assistant-s-card}

**La página.** Un asistente tiene una única página, sin pestañas. La cabecera dice qué es, quién es su responsable, su nivel de riesgo y sus personas, con un botón **Chat** (abre producción si puedes hablar con él; si no, el primer entorno que lo permita) y una fila por entorno. Al lado, una tarjeta te dice qué necesita a alguien: entornos que no están sanos, alertas activas, conexiones pendientes de aprobación o demasiadas ejecuciones fallidas. Cuando no hay nada, está en verde y dice **All in order**. Debajo vienen las cifras clave, *What it connects to* y *From failure to fix*. El menú **⋯** de la cabecera tiene el resto: editar los detalles, abrir los traces, el repositorio, gestionar personas y mostrar la versión del código en cada trace.

**Summary.** Bajo la cabecera, un resumen responde a "¿qué tal va este asistente?" sin abrir otras pantallas. Todo lo que contiene cubre **un periodo**, que se elige en su parte superior: **This month** (el predeterminado, desde el día 1 hasta ahora), **7 days**, **30 days** o **90 days**. La elección se guarda en el enlace, así que puedes compartir la vista. Cada cifra se compara con el periodo anterior: para *This month*, los mismos días del mes pasado; para los demás, el tramo de la misma duración justo antes. Cuatro tarjetas dan las cifras clave, con una barra cuando la cifra es un porcentaje: **Reliability** (proporción de ejecuciones sin errores), **Cost** (con el presupuesto y la previsión de fin de mes cuando el periodo es este mes), **Answer quality** (tasa de aprobados del último run de evaluación del periodo y su variación respecto al run anterior) y **Security** (detecciones y llamadas bloqueadas, y si no hay ninguna alerta activa). Cada tarjeta abre la pantalla donde vive esa cifra. **Causes and recent changes** abre un panel lateral con dos listas. **What changed, and what happened next** enumera, de lo más reciente a lo más antiguo, los despliegues, runs de evaluación y alertas del periodo, para que veas si un problema empezó después de un cambio. **Why executions fail** muestra las tres causas principales, con su proporción y si han crecido desde el periodo anterior. **From failure to fix** cuenta las ejecuciones fallidas del periodo (un error, una puntuación baja de un evaluador o de una persona, o un pulgar abajo) y hasta dónde llegaron: **Failed**, **Reviewed** (una persona las puntuó o las añadió a un dataset), **In a dataset** y **Fixed** (en un dataset y pasando en la última evaluación terminada de cada dataset que la contiene). Cada paso incluye los posteriores; haz clic en uno para listar sus fallos y abrir sus traces. Mira las 1.000 ejecuciones más recientes del periodo y avisa cuando las cifras son parciales. Una tarjeta o una lista se omite cuando no tienes permiso para verla. No interviene ninguna IA: todo sale de las mismas cifras que el resto del dashboard.

**Entornos.** Mientras no haya nada desplegado, la sección muestra una breve guía **Set up** con un botón **Add your first deployment**. **Edit details** está en el menú **⋯** de la cabecera. Una fila por entorno con las comprobaciones de salud de las últimas 24 horas en barras, su tiempo de actividad, su latencia y quién puede llamarlo. Haz clic en quién puede llamarlo, o en **Details** en el menú **⋯** de la fila, para abrir un panel lateral con las personas y grupos, las URLs, cómo se autentica, la versión y el último despliegue. Ese menú también tiene **Deploy**, **Chat**, **Sync** y **Edit**. MemTrace llama a `GET /health` de cada entorno desde el servidor: el endpoint debe estar abierto (sin credenciales) y responder `2xx`. Un `2xx` rápido es **Up**, uno lento (más de 1,5 s) es **Degraded**, cualquier otra cosa es **Down**, y un despliegue solo pasa a Down después de dos comprobaciones fallidas seguidas. Un job en segundo plano se ejecuta cada minuto y comprueba los entornos que toca: producción cada minuto y los demás entornos cada cinco, salvo que elijas otro intervalo. **Sync** en un entorno lo comprueba al momento (como mucho una vez cada 10 segundos). El historial se conserva 30 días. Por seguridad, MemTrace se niega a llamar a redes privadas, loopback y direcciones de metadatos de la nube, y no sigue redirecciones: un entorno cuyo `/health` esté en tu red interna necesita que tu administrador permita las redes privadas para el job (`HEALTH_PROBE_ALLOW_PRIVATE_NETWORKS`). MemTrace guarda cómo se autentica una API (API key, OAuth 2.0, TLS mutuo), nunca el secreto.

El panel lateral de un entorno enumera **quién puede llamarlo**: usuarios, grupos de tu proveedor de identidad o toda la organización. Un *grupo* es un nombre o id de grupo de tu proveedor de identidad (el mismo que asignaste en Settings → Identity). Para añadir una *persona*, busca en la organización por nombre o email: cada resultado muestra su foto. Esto es documentación y sincronización: MemTrace no lo impone, porque no es la puerta de entrada de tu asistente.

**Conexiones.** Los servidores MCP, herramientas y agentes que usa el asistente, cada uno marcado como declarado, visto en los traces o ambas cosas. Las herramientas y los servidores MCP muestran sus llamadas y su tasa de error en el rango elegido en *Calls in* (los mismos rangos que en el resto de MemTrace) (las cifras de un servidor suman las de sus herramientas); el *Last seen* de una herramienta no está limitado por ese rango. Cada una es una tarjeta con sus llamadas, su tasa de error y su estado, primero las que esperan aprobación; fíltralas por estado (All, Pending, Approved, Blocked). **Approve** está en la tarjeta; bloquéala, abre su trace de evidencia, vincúlala al catálogo o elimina su declaración desde su menú **⋯**. El botón **+** declara una conexión o busca nuevas. Cualquier cosa vista en los traces que nadie haya aprobado se marca para revisión; gobierno la aprueba o la bloquea. MemTrace busca por su cuenta herramientas, servidores MCP y otros agentes en los traces de los últimos 7 días, cada 10 minutos, así que uno nuevo aparece para revisión sin que nadie lo pida; *Find tools in traces* hace lo mismo en el momento. Un servidor u otro agente se detecta cuando el SDK lo nombra en los spans (consulta [Herramientas MCP](/es/library/tracing#mcp-tools) y [llamadas a otros agentes](/es/library/tracing#calls-to-other-agents)). Un agente visto de esta forma se puede vincular a mano con uno del catálogo al aprobarlo.

**Conexiones no aprobadas (drift).** Cada servidor MCP, herramienta o agente que aparece en los traces y que nadie ha aprobado ni bloqueado se muestra en la campana de notificaciones, un aviso por cada uno, a las personas que pueden leer el asistente; desaparece en cuanto gobierno decide. El menú **⋯** de cada tarjeta (y cada aviso) tiene *Open evidence trace*, el trace más reciente en el que se vio la llamada (deja de abrirse cuando tu retención borra ese trace). Para recibirlo también por email, abre el asistente y usa *Email on new connections* en el menú **+** de las conexiones (requiere permiso para gestionar el asistente; hasta 10 direcciones, y se aplica el límite diario de emails de la organización): cada conexión nueva se envía por email una vez, incluidas las que ya están pendientes. Esto es solo detección: MemTrace no detiene ninguna llamada, ni siquiera a una conexión bloqueada.

**Hablar con él.** Edita el agente y rellena **Chat endpoint**: la ruta de su chat (por ejemplo `/api/chat`). Es una sola ruta para todo el agente, la misma en DEV, PRE y PRO; el host de cada entorno viene de su despliegue, así que los detalles de cada entorno muestran la URL de chat definitiva. El agente también indica en qué claves JSON va el mensaje (por defecto `message`), dónde vuelve la respuesta (por defecto `reply`, o una ruta con puntos como `data.answer`) y, opcionalmente, el id de conversación (por ejemplo `session_id`, en la petición y en la respuesta). Entonces la cabecera muestra un botón **Chat**, y cada entorno tiene **Chat** en su menú **⋯**, para abrir un pequeño chat abajo a la derecha de MemTrace. Se queda ahí mientras te mueves por el dashboard; minimízalo, empieza una conversación nueva con ↺ o ciérralo con ✕. Abrirlo en otro entorno empieza una conversación nueva. MemTrace hace la llamada desde su servidor (con las mismas reglas de red que las comprobaciones de salud) y no guarda la conversación. **Chat** solo aparece en los entornos cuya API no necesita credenciales, porque MemTrace no almacena secretos. Si el agente usa el SDK, cada pregunta es un trace normal. Opcionalmente, rellena **Trace id field** con la clave de la respuesta que lleva el id de su trace (por ejemplo `trace_id`, obtenido de `memtrace.current_trace_id()`): así cada respuesta del chat tiene 👍/👎 y el voto se guarda en ese trace, como [feedback de usuarios](/es/library/feedback). Pulsar el otro botón cambia tu voto.

**Repositorio.** Edita el agente y rellena **Source repository**: el proveedor (GitHub, GitLab o Bitbucket), la URL del repositorio y, opcionalmente, el workflow que lo despliega. La URL debe ser `https://`, sin credenciales, y su host debe coincidir con el proveedor. El enlace está en el menú **⋯** de la página del asistente. En cada despliegue también puedes fijar la **rama o etiqueta que se despliega** (por ejemplo `develop` en DEV y `main` en PRO); aparece como *Deploys from* en sus detalles. En el mismo menú **⋯** de la cabecera, **Show the code version on every trace** te da las dos líneas que hay que añadir a tu Dockerfile y a tu CI para que cada trace lleve el commit que lo produjo (consulta [Configuración](/es/library/configuration#code-version-on-every-trace)); con el repositorio declarado, esa versión enlaza al commit en tu repositorio, en el trace, en la lista de traces y en cada run de evaluación.

**Desplegar.** Con el repositorio, el workflow y la rama de un entorno rellenados, ese entorno tiene **Deploy** en su menú **⋯**. MemTrace no compila ni despliega nada: pide a GitHub Actions que ejecute *tu* workflow, y tu workflow hace el trabajo. Al pulsarlo se muestra la rama, el commit al que apunta hoy y si ese commit tiene una evaluación offline aprobada (consulta la *puerta de despliegue* más abajo). Si la tiene, **Deploy** lanza el workflow; los detalles del entorno muestran entonces el último despliegue (*Deployed · 3a08213 · 5 minutes ago*) tal como lo informa GitHub. Solo puede haber un despliegue en curso por entorno.

La **puerta**: un commit solo se puede desplegar si el run de evaluación lanzado desde tu CI sobre exactamente ese commit pasó, con cada evaluador booleano en su objetivo (80 % salvo que fijes otro [objetivo para ese evaluador](/es/platform/evaluation#evaluator-targets)). Las evaluaciones ejecutadas en un portátil con cambios sin confirmar no cuentan, y volver a un commit que ya se desplegó con éxito no necesita una evaluación nueva. En una emergencia, una persona con el permiso de gobernanza puede marcar *Deploy anyway* y escribir por qué; el motivo queda en el historial de despliegues.

Tu workflow debe aceptar tres entradas y poner a su run el nombre a partir de la última, para que MemTrace pueda relacionar el resultado de GitHub con el despliegue:

```yaml
on:
  workflow_dispatch:
    inputs:
      sha: { required: true }
      environment: { required: true }
      deploy_id: { required: true }
run-name: Deploy ${{ inputs.deploy_id }} to ${{ inputs.environment }}
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { ref: "${{ inputs.sha }}" }
      - run: docker build --build-arg GIT_SHA=${{ inputs.sha }} -t my-assistant .
      # …push the image and deploy it to ${{ inputs.environment }}
```

Desplegar desde MemTrace funciona con GitHub y con gitlab.com ([Desplegar con GitLab](./deploy-gitlab)); Bitbucket todavía no está soportado. Para GitHub, tu administrador debe configurarlo una vez (la guía completa paso a paso, incluida la dirección pública para uso local, está en [Configurar los despliegues desde MemTrace](./deploy-setup)): crear una GitHub App con *Contents: read*, *Actions: write* y *Metadata: read*, instalarla en los repositorios de tus asistentes y apuntar su webhook (evento *Workflow runs*) a `/api/v1/webhooks/github`. Sus credenciales viven en el entorno del servidor (`GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`), nunca en la base de datos ni en el navegador. Sin ellas todo lo demás funciona y **Deploy** indica que no está configurado.

## Clasificación de riesgo {#risk-classification}

Cada agente declara lo arriesgado que es su caso de uso: `minimal`, `limited` o `high` (en el espíritu de la Ley de IA de la UE), además de su **finalidad prevista** y sus **limitaciones conocidas**. La finalidad es obligatoria para `high`. Un agente nuevo está **sin clasificar**, que no es lo mismo que `minimal`: significa que nadie lo ha revisado todavía, así que aparece como una advertencia.

El nivel se declara y se gestiona en **Settings › organization › Risk & retention**, junto al periodo de retención de cada nivel: los traces de un agente se conservan durante el periodo de su nivel ([Protección de datos](./data-protection#how-long-traces-are-kept)). Allí cada agente tiene **Classify** o **Change level**, que abre un diálogo con el nivel, la finalidad y las limitaciones, y avisa si el nuevo nivel acorta la retención de sus traces.

En el resto de sitios el nivel es de solo lectura: un chip en cada tarjeta del catálogo (**High risk**, **Minimal risk**, **Unclassified**) con un filtro **Risk** y un recuento de los agentes sin clasificar, y el nivel **Risk** en la cabecera de la página del agente, que enlaza a Settings.

Clasificar requiere el permiso `governance:manage`. **Bajar** el nivel requiere un administrador de la organización (`org:manage`), para que las personas sujetas a los requisitos de un nivel no puedan quitárselos. Cada cambio va al [registro de auditoría](./data-protection#the-audit-log) con el nivel anterior y el nuevo. El nivel es una declaración: depende del caso de uso, no de los traces, y MemTrace no comprueba que sea correcto.

## Aprobado frente a desplegado {#approved-versus-deployed}

Alguien con `governance:manage` firma, por entorno, lo que se aprobó: versiones de prompt, modelos, herramientas, servidores MCP, otros agentes y la evaluación que respaldó la decisión. MemTrace lo compara cada 10 minutos con los traces de ese entorno (atributo de recurso `deployment.environment.name`) de las últimas 24 horas. Por ahora solo está disponible por la API.

| Resultado | Significado |
|---|---|
| `match` | Los traces lo nombran y estaba aprobado |
| `differs` | Los traces muestran otra cosa: se registra un hallazgo |
| `not_observable` | Los traces no nombran lo necesario. Nunca se da por correcto |

- Un hallazgo dice quién firmó, cuándo, qué se aprobó, qué se vio, la primera traza y el hash de la ficha. Aparece en la lista de pendientes y se envía una vez por email a los destinatarios de avisos de conexiones del agente.
- Volver a una versión de prompt o a un modelo ya aprobados no genera hallazgo. Las herramientas y conexiones se comparan solo con la aprobación vigente.
- Una vez al día se recalcula el hash de cada ficha. Si el contenido cambió, o una versión de prompt o evaluación referenciada ya no existe, la ficha queda como `mutated` y deja de valer.
- MemTrace detecta y avisa. No bloquea despliegues.

| Endpoint | Descripción |
|---|---|
| `GET /experiments/{experimentId}/approved-scopes/draft?environment=` | Una ficha prerrellenada con lo que corre ahora |
| `GET, POST /experiments/{experimentId}/approved-scopes` | Historial; firmar `{ environment, prompts, models, connections, evaluationRunId, note }` |
| `GET, POST /experiments/{experimentId}/scope-check` | Comparar un entorno (`?environment=`); `POST` comprueba todos ahora y registra los hallazgos |
| `GET /experiments/{experimentId}/scope-findings` | Hallazgos del agente |
| `GET /scope-findings/pending` | Hallazgos de todos los experimentos que puedes leer |

## API {#api}

| Endpoint | Descripción |
|---|---|
| `PUT /experiments/{experimentId}/risk` | Clasifica el agente: `{ level, intendedPurpose, knownLimitations }`. Devuelve la tarjeta, cuyo `risk` tiene el nivel (`null` = sin clasificar), quién lo clasificó y cuándo. `403` si intentas bajar el nivel sin ser administrador de la organización |
| `GET /organizations/{organizationId}/assistants` | El catálogo |
| `GET, PATCH /experiments/{experimentId}/assistant` | La tarjeta de un experimento; edita su descripción, responsable, ciclo de vida o endpoint de chat (`chat`: `path`, `requestField`, `responseField`, `sessionField`; `null` lo elimina) |
| `GET /experiments/{experimentId}/assistant/deploy-gate?sha=` | ¿Se puede desplegar este commit? Responde `allowed` y un `verdict` (`allowed`, `rollback`, `no_evaluation`, `evaluation_running`, `only_dirty_runs`, `failed`, `insufficient_runs`) con el motivo y las evaluaciones que se comprobaron. Un commit se puede desplegar cuando su última evaluación offline, lanzada desde el CI sobre ese commit exacto, alcanza el objetivo de tasa de aprobados de cada evaluador booleano (80 % salvo que la configuración de puntuación del evaluador diga otra cosa) y puntuó todos los elementos del run: si algunos elementos no llegaron a ejecutarse (una cuota del LLM, un timeout), los evaluadores solo puntuaron el resto y el run se rechaza. Las evaluaciones ejecutadas con cambios sin confirmar no cuentan |
| `GET, POST /experiments/{experimentId}/assistant/deployments/{id}/deploy` | `GET`: la rama, el commit al que apunta y el veredicto de la puerta, sin desplegar. `POST { bypassReason? }`: inicia el despliegue (`202`); `409` con el veredicto de la puerta si el commit no se puede desplegar; `503` si el proveedor no está configurado |
| `GET, PUT, DELETE /experiments/{experimentId}/assistant/ci-credential` | Token de acceso de GitLab del agente. `GET` dice si hay uno, nunca su valor; `PUT { token }` devuelve el secreto del webhook una sola vez; escribir requiere `governance:manage` |
| `GET /experiments/{experimentId}/assistant/deployments/{id}/deploys` | Historial de despliegues de un entorno, los más recientes primero (`limit`) |
| `GET /experiments/{experimentId}/assistant/environments` | Entornos de la organización |
| `POST /experiments/{experimentId}/assistant/deployments` | Desplegar en un entorno |
| `PATCH, DELETE /experiments/{experimentId}/assistant/deployments/{id}` | Editar o eliminar un despliegue |
| `GET /experiments/{experimentId}/assistant/deployments/{id}/health` | Historial de comprobaciones de salud (`hours`, `limit`) |
| `POST /experiments/{experimentId}/assistant/deployments/{id}/health/check` | Comprobar ahora |
| `POST /experiments/{experimentId}/assistant/deployments/{id}/chat` | Hablar con el agente en ese entorno: `{ message, sessionId }` → `{ reply, sessionId, latencyMs }` |
| `GET, POST /experiments/{experimentId}/assistant/deployments/{id}/access` | Quién puede llamarlo; añadir acceso |
| `DELETE /experiments/{experimentId}/assistant/deployments/{id}/access/{grantId}` | Quitar acceso |
| `GET /experiments/{experimentId}/assistant/people?q=` | Buscar personas de la organización por nombre o email (requiere gobernanza) |
| `GET /connections/pending` | Conexiones no aprobadas en uso, en todos los experimentos que puedes leer |
| `GET, PUT /experiments/{experimentId}/assistant/connections/recipients` | Quién recibe email sobre conexiones no aprobadas |
| `GET, POST /experiments/{experimentId}/assistant/connections` | Conexiones con su uso; declarar una |
| `POST /experiments/{experimentId}/assistant/connections/sync` | Registrar las herramientas, servidores MCP y agentes vistos en los traces |
| `PATCH, DELETE /experiments/{experimentId}/assistant/connections/{id}` | Aprobar o bloquear; eliminar una declaración |
