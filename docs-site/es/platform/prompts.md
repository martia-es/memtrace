# Prompts

El lugar donde viven los prompts de tus agentes, con su historial. Un prompt pertenece a la organización y está asociado a uno o más agentes, así que puedes filtrar por agente y compartir un mismo prompt entre varios.

## La lista: qué está en marcha {#the-list-what-is-live}

Una tabla blanca con una fila por prompt y fragmento: el **nombre** con un icono y su tipo (*Prompt* o *Fragment*), la versión **latest** (la última) y, para `dev`, `pre` y `pro`, la versión a la que apunta cada etiqueta, con un punto: verde azulado cuando está sincronizada y naranja cuando va por detrás de la última versión (*3 behind*). Un guion significa que ese entorno todavía no tiene etiqueta. Pasa el ratón por una fila para ver **Open →**.

Acota la lista con el selector **All / Prompts / Fragments** y los chips de estado (*Behind in PRO*, *Not released*, *In sync*; vuelve a hacer clic en un chip para quitarlo); ambos se guardan en el enlace. La tabla da por hecho los entornos habituales `dev`, `pre` y `pro`; cualquier otra etiqueta aparece junto al nombre. **Show archived** está en el menú **⋯**. **+ New prompt** y **+ New fragment** están arriba.

## Versiones {#versions}

Cada guardado crea una **versión inmutable** nueva, identificada por un **hash corto de su texto** (como `7f3a9c2`, igual que en git): el texto, las variables que usa, quién la guardó, cuándo y un mensaje sobre lo que cambió. Las versiones nunca se editan ni se borran, así que siempre puedes ver exactamente qué se ejecutó en cada momento. Guardar un texto idéntico al de la última versión se rechaza: no hay nada que versionar. Dos versiones con el mismo texto comparten el mismo hash. El número de versión (`v1`, `v2`…) sigue existiendo: pasa el ratón por un hash para verlo y úsalo en los enlaces y en el SDK.

Las variables se escriben `{{city}}`; MemTrace las detecta al guardar y las muestra en la versión.

La página de un prompt tiene dos columnas. A la izquierda, los entornos y, debajo, la lista de versiones. A la derecha, la versión que has elegido.

**Environments** (arriba a la izquierda): una tarjeta por entorno (`dev`, `pre`, `pro`) con la versión que ejecuta, si está *up to date* o *N versions behind*, y lo que informan los agentes (*agent on v9*, o *no agent has reported it yet*). Dentro de una tarjeta que va por detrás, **Promote vN** mueve ese entorno a la última versión (o **Request approval** cuando el paso lo requiere). El botón **⋯** de una tarjeta abre sus opciones: el estado del agente, un motivo, **Point to…** cualquier versión y **remove the tag**. **Versions** (debajo): una cronología en la que puedes buscar por hash (`7f3a`), número (`12`) o una palabra del mensaje, agrupada por mes, con sus etiquetas, quién la creó y dónde se ejecuta.

**A la derecha**, la versión que has elegido, con **Edit as new version**, tus **custom tags** (etiquetas personalizadas) como chips con un icono de etiqueta (**New tag** añade una) y cuatro pestañas:

- **Prompt**: el texto a todo el ancho, con las líneas numeradas y las `{{variables}}` resaltadas. Una barra fina debajo enumera las variables y los fragmentos que incluye la versión, y un mapa **Dependencies** plegado muestra el resto.
- **Changes**: el diff de texto contra cualquier otra versión.
- **Performance**: cómo se comporta la versión que has elegido en traces reales (últimas 24 horas, 7 o 30 días) frente a otra, por defecto la versión de la que procede. Obtienes errores, latencia p95, coste por trace, tasa de 👍 y tus evaluadores, cada uno indicando si ha mejorado o empeorado. En los errores también dice si la diferencia es fiable (los intervalos del 95 % de las dos versiones no se solapan). Debajo, los errores día a día y qué falló en esta versión. **Open the traces in Conversations** te lleva a los traces que hay detrás de las cifras.
- **Test**: ejecuta el agente real con **A message**, o parte de **A failed trace**.

Todo lo que no se refiere a una versión concreta se abre en un único panel lateral, **Release rules**, desde arriba (muestra cuántas solicitudes hay pendientes): la política de promoción, las aprobaciones y el historial de todos los movimientos de etiquetas, los más recientes primero. Los enlaces antiguos con `?tab=` siguen abriendo la vista correcta.

Para cambiar un prompt, abre una versión y pulsa **Edit as new version**. La nueva versión recuerda de cuál partió, que es la que **Changes** usa por defecto.

**Changes** muestra dos versiones en paralelo, línea a línea, con números de línea y un resumen (*2 lines rewritten, 1 added*): en rojo lo que se ha quitado y en verde lo que se ha añadido. Puedes comparar la versión seleccionada con cualquier otra.

## Etiquetas: qué versión se ejecuta dónde {#tags-which-version-runs-where}

Una etiqueta (tag) es un rótulo que apunta a una versión. Las etiquetas `dev`, `pre` y `pro` (los entornos de tu organización) indican qué versión usa cada entorno; también puedes crear **etiquetas personalizadas** como `canary` o `test`.

- Mover una **etiqueta personalizada** requiere `prompt:write` y ninguna aprobación.
- Mover una **etiqueta de entorno** (`dev`, `pre`, `pro`) requiere `prompt:promote`, que el rol `technical` tiene por defecto.
- Cada movimiento se guarda en el **historial** del prompt: de qué versión a cuál, quién lo hizo, cuándo y el motivo que escribiste. El autor aparece con su nombre (o su email si no tiene nombre).
- Una versión se puede obtener por número (`3`) o por etiqueta (`pro`), también a través de la [API](./api#prompts).
- **Una etiqueta personalizada es un canal con tu propio nombre.** Un agente la sigue con `memtrace.prompts.get("weather-system", tag="canary")` y recibe la versión a la que apunta, así que mover la etiqueta actualiza el agente sin volver a desplegarlo. En la fila **Custom tags**, bajo las tarjetas de entorno, cada etiqueta es un chip con el número de agentes que la siguen; haz clic en él para verlos (entorno, versión en ejecución, último informe) y para mover o quitar la etiqueta, y usa **+ New tag** para etiquetar la versión que estás viendo. Una etiqueta de la que ningún agente ha informado lo indica, con la línea que hay que pegar en el agente y un botón **Copy**. Los nombres usan letras minúsculas, dígitos, `-` y `_`, empiezan por una letra y tienen hasta 32 caracteres; `dev`, `pre` y `pro` son entornos y no se pueden crear aquí. El agente elige su etiqueta en su código; elegirla desde esta página todavía no está disponible.

## Archivar en lugar de borrar {#archive-instead-of-delete}

**Archive** oculta un prompt de la lista (vuelve a mostrarlo con *Show archived*) y bloquea las versiones nuevas y los movimientos de etiquetas. No se pierde nada: **Restore** lo recupera con todo su historial. El nombre de un prompt no se puede reutilizar dentro de una organización, aunque el antiguo esté archivado.

## Quién puede hacer qué {#who-can-do-what}

| Permiso | Qué permite |
|---|---|
| `prompt:read` | Ver prompts y versiones, compararlas y leer el historial de etiquetas. Todos los roles lo tienen |
| `prompt:write` | Crear prompts, guardar versiones, mover etiquetas libres, archivar y restaurar |
| `prompt:promote` | Mover las etiquetas de entorno (`dev`, `pre`, `pro`) |
| `prompt:approve` | Aprobar o rechazar [solicitudes de aprobación](#approvals-a-second-opinion-before-a-change). `technical` y `business` lo tienen |
| `approval:manage` | Definir las reglas de aprobación de la organización y de sus experimentos. `org_admin` lo tiene |

Los permisos se aplican al rol en la organización o al rol en cualquier agente al que pertenezca el prompt. Consulta [Roles y permisos](./roles-and-permissions).

## Úsalos desde tu agente {#use-them-from-your-agent}

El [SDK de Python](/es/library/prompts) lee el prompt de un entorno con `memtrace.prompts.get("weather-system")` y sigue su etiqueta: mueves `pro` aquí y el agente cambia en cuestión de segundos, sin volver a desplegarlo. Cada uso queda escrito en el trace, así que puedes filtrar los traces (y spans) de una versión.

## Qué se ejecuta de verdad {#what-really-runs}

Cada tarjeta de entorno dice lo que informan los agentes sobre él, y sus opciones **⋯** dan el detalle: la versión que cada agente dice estar usando. *Up to date* significa que ejecuta la versión a la que apunta su etiqueta; *Catching up* significa que la etiqueta se movió y el agente todavía no la ha recogido (tarda hasta 30 segundos, o más si alguna réplica está desactualizada); *Fixed version* es un agente que pidió un número de versión en lugar de una etiqueta; *Not reporting* significa que no informa desde hace 15 minutos. En la lista de versiones, una versión que se está ejecutando en algún sitio indica **Running in pro**. Los agentes solo informan cuando leen su prompt con el SDK.

## Traces de una versión {#traces-of-a-version}

**Open the traces in Conversations**, en **Changes**, te lleva a los traces que usaron la versión seleccionada, para que puedas abrir la conversación que hay detrás de cualquier cifra de Evidence.

El enlace también funciona en sentido contrario. Un trace, una conversación y cada elemento de un run de evaluación muestran el **prompt y la versión** que los produjeron (`weather-system v2`), y al hacer clic se abre esa versión aquí. En **Conversations**, `?prompt=weather-system&pv=2` filtra la lista a una versión, y una columna *Prompt* la muestra en cada fila.

Un agente solo aparece cuando lee el prompt con [`memtrace.prompts`](/es/library/prompts) y lo compila dentro de un paso trazado. Para obtener una conversación por sesión de chat, envuelve cada turno en [`memtrace.session(...)`](/es/library/conversations); si no, cada turno es un trace aislado.

## Evidencia: qué hizo cada versión {#evidence-what-each-version-did}

**All versions side by side**, en **Changes**, muestra, para cada versión que tuvo tráfico en las últimas 24 horas, 7 o 30 días, lo que ocurrió en los traces que la usaron:

| Columna | Significado |
|---|---|
| Traces | Traces en los que un agente usó esta versión. Un trace que usó dos versiones cuenta para ambas |
| Errors | % de esos traces en los que falló **algún** paso (un agente a menudo responde después de que falle una herramienta) |
| Latency p95 | Duración de la respuesta completa; el 95 % fueron más rápidas que esto |
| Cost / trace | Tokens × el precio del modelo. Un **+** significa que algún modelo no tiene precio conocido, así que el coste real es mayor; un guion, que ninguno lo tiene |
| User approval | % de pulgares arriba del [feedback de usuarios](/es/library/feedback), y cuántos traces se valoraron |
| Una columna por evaluador | Resultados de tus [evaluaciones offline](./evaluation) sobre los traces que usaron la versión: tasa de aprobados (sí/no), media (numérica) o número de elementos |
| Main failure | La causa más frecuente en lenguaje sencillo, como en los fallos de Overview |

Las versiones con menos de 30 traces se marcan como **few traces**: sus cifras son solo orientativas. Debajo de la tabla, **What failed most** suma las principales causas de fallo de todas las versiones.

Encima del diff de texto, las tarjetas de **comportamiento** ponen dos versiones una al lado de la otra, una tarjeta por métrica con una barra para cada versión, y dicen qué ha ido *better*, *worse* o *no change* (un movimiento de menos del 5 % es ruido). Cuando alguna de las versiones tiene menos de 30 traces avisa de que las diferencias pueden ser casualidad. Úsalo con un periodo y un tráfico parecidos para ambas: una versión que se ejecutó en una semana tranquila no es comparable con otra que se ejecutó en una semana de mucho movimiento.

Para ver los resultados de los evaluadores por versión, ejecuta `run_experiment` en el mismo proceso que el agente, leyendo el prompt con `memtrace.prompts`, de modo que el trace de cada elemento lleve la versión que usó. Para ver la evidencia hace falta permiso para leer los datos del agente (`prompt:read` y acceso de lectura al experimento).

## Política de promoción: evalúa antes de promocionar {#promotion-policy-evaluate-before-you-promote}

Mover `pro` cambia en segundos lo que dice producción. Una **política de promoción** hace que ese movimiento dependa de evidencias: una versión solo puede llegar a un entorno protegido si una evaluación offline de **esa versión exacta** pasa. Es opcional y va por prompt: sin política, todo funciona como antes.

Abre **Tags & history → Promotion policy**, pulsa **Add policy** y elige:

- **Evaluate against**: un dataset del agente.
- **Passing runs in a row**: de 1 a 10 (1 por defecto). Con un modelo no determinista, un aprobado es un indicio, no una prueba; súbelo para los prompts que importan.

Con una política:

- Los **entornos protegidos** son todos excepto el primero (`dev` por defecto, donde iteras). Muestran la etiqueta *protected*. Las etiquetas libres y la eliminación de una etiqueta nunca se comprueban.
- Cuando eliges una versión para un entorno protegido y pulsas **Move**, MemTrace primero muestra el veredicto: *Evaluation passed*, *Not evaluated*, *Evaluation running*, *Evaluation failed* (con los evaluadores por debajo de su objetivo) o *More evaluations needed*. Solo *passed* te permite promocionar.
- **Un run cuenta para una versión** cuando todos los elementos del run que tienen un trace usaron esa versión. Los runs que mezclan versiones, o que usaron otro dataset, se ignoran. Así que ejecuta la evaluación con el agente leyendo el prompt a través de [`memtrace.prompts`](/es/library/prompts).
- Un run pasa cuando cada evaluador de sí/no alcanza su tasa de aprobados objetivo (80 % salvo que fijes otro [objetivo para ese evaluador](./evaluation#evaluator-targets)) y ha puntuado todos los elementos. Cuentan los runs más recientes: un fallo posterior bloquea, un aprobado posterior desbloquea.
- **Volver atrás es instantáneo.** Apuntar una etiqueta de nuevo a una versión que ya tuvo es un rollback y no necesita una evaluación nueva, a menos que esa versión solo llegara allí saltándose la evaluación.
- **Emergencias.** Alguien con el permiso de gobernanza puede marcar **Promote anyway**, escribir por qué (de 5 a 500 caracteres) y mover la etiqueta. El historial conserva *skipped the evaluation: "reason"*.
- Si se borra el dataset de la política, las promociones quedan **bloqueadas** hasta que elijas otro: la puerta nunca se abre sola.

Cambiar o quitar la política requiere `prompt:promote`, y el historial muestra quién movió qué y qué veredicto obtuvo.

## Aprobaciones: una segunda opinión antes de un cambio {#approvals-a-second-opinion-before-a-change}

Por defecto, una persona publica una versión y una persona mueve una etiqueta. Si tu organización quiere que alguien más lo revise primero, puede activar las **aprobaciones**. Son opcionales y se definen **por acción y por etapa**, así que cada organización escribe su propio proceso:

| Acción | Qué pide |
|---|---|
| **Publicar una versión** | Una versión nace como **borrador** (como una pull request). Solo se convierte en una versión normal cuando se aprueba. Solo el perfil `technical` puede aprobarlo |
| **Mover una etiqueta de entorno** | Una regla **por entorno**: `dev`, `pre`, `pro`… Por ejemplo, `dev` necesita una persona técnica, mientras que `pre` y `pro` necesitan una persona técnica **y** una de negocio |

### Escribir las reglas {#writing-the-rules}

Un **org admin** abre **Admin → organization → Approvals** y, para cada acción y entorno, elige:

- **Perfiles y cuántos**: "1 aprobación de `technical`", "1 de `business`"… Una persona cuenta por el perfil que tiene.
- **Aprobadores por defecto** (opcional): personas concretas que **siempre deben aprobar**, además de los perfiles.

La pestaña dibuja el recorrido de un cambio de izquierda a derecha: *Publish a version*, y después cada entorno, unidos por una línea. Bajo cada parada hay un avatar por requisito: un cuadrado con la letra del perfil (*Any Technical*, o *2 × Technical* cuando hace falta más de uno), o una persona que siempre debe aprobar, marcada como **Always**, con su foto de perfil (sus iniciales si no tiene). Un paso sin regla dice **No approval**. **Edit rule** abre la regla en un panel lateral con un resumen en lenguaje sencillo de lo que vas a guardar; ahí está también **Remove rule**. La pestaña **Approvals** de cada prompt muestra el mismo recorrido para ese prompt, con sus solicitudes debajo como historial de aprobaciones. Cuando un paso tiene una solicitud esperando, también dice **qué falta**: cada avatar muestra *Approved* o *Missing*, y la parada cuenta cuántas aprobaciones faltan todavía.

Un entorno sin regla funciona como antes. Quitar una regla desactiva las aprobaciones para él.

Cada experimento tiene su propia pestaña **Approvals** (**Admin → experiment**). Parte de las reglas de la organización y solo puede hacerlas **más estrictas**: pedir más personas, añadir un perfil o añadir un aprobador por defecto. No puede pedir menos que la organización; lo que viene de la organización aparece marcado como *Set by the organization* en el gráfico. Cuando un prompt pertenece a varios agentes, se aplica la regla más estricta entre la de la organización y las de todos ellos.

**Eximir a un agente.** Una regla que un agente no puede cumplir nunca (por ejemplo, *1 technical aprueba una publicación* en un agente cuyo único miembro técnico es la persona que la solicita, porque tu propia aprobación nunca cuenta) lo bloquearía para siempre. En la pestaña **Approvals** de un agente (**Admin → experiment**), un **org admin** elige, para cada paso en el que la organización tiene una regla, qué hace ese agente: **Follow the organization's rule** (y, opcionalmente, pedir más), **Use its own rule instead** (la regla de la organización deja de aplicarse a este agente en ese paso) o **No approval**. Cada paso dice en cuál está, y un solo **Save** lo aplica. Los demás agentes mantienen la regla de la organización y el resto de pasos no cambia. Si un prompt pertenece a varios agentes y uno de ellos sigue la regla de la organización, esa regla sigue aplicándose al prompt. Cada cambio queda registrado en el registro de auditoría.

### Pedir y aprobar {#asking-and-approving}

1. Con una regla activa, guardar una edición crea un **borrador**, y mover una etiqueta protegida muestra **Request approval** en lugar de **Move**. Escribe una nota para los revisores. Puedes **añadir aprobadores** a esa solicitud además de los de la regla, y añadir más después.
2. Las personas que pueden decidir la ven, para el agente que tienen abierto, en **Waiting for your approval**, en la parte superior de **Overview** y de la lista de Prompts, como un contador junto a **Prompts** en el menú y como una marca **needs your approval** en la fila del prompt. Deciden en la página **Approvals** del prompt. Cada una puede **Approve** o **Reject** y comentar.
3. Cuando está todo lo que pide la regla, el cambio **ocurre solo**: el borrador se publica o la etiqueta se mueve. El historial muestra *Approved by …* y quién lo pidió.

Lo que conviene saber:

- **No puedes aprobar tu propia solicitud.** Tu aprobación nunca cuenta.
- **Todos los aprobadores por defecto tienen que aprobar**, aunque ya se haya alcanzado el mínimo.
- **Un solo rechazo cierra la solicitud.**
- **La puerta de evaluación sigue aplicándose.** Si el prompt tiene una [política de promoción](#promotion-policy-evaluate-before-you-promote), ni siquiera puedes abrir una solicitud de promoción para una versión que no la pasaría, y la puerta se vuelve a comprobar cuando se mueve la etiqueta. Si detiene el movimiento, la solicitud permanece *approved* con el motivo y puedes **try again** (volver a intentarlo) más tarde.
- **Volver atrás es instantáneo.** Apuntar una etiqueta de nuevo a una versión que ya sirvió no necesita aprobación.
- **¿Nadie podría aprobar?** MemTrace te lo dice al abrir la solicitud (por ejemplo, "needs 2 approvals from `business` but only 1 other person has that profile"), en lugar de dejarla atascada.
- Una solicitud que nadie responde **caduca a los 7 días**. Puedes **cancelar** tu propia solicitud en cualquier momento.
- Si una organización hace una regla más estricta después de abrirse una solicitud, la solicitud se juzga con la regla nueva.

## Try it: prueba una versión en el agente real {#try-it-test-a-version-in-the-real-agent}

El panel **Try it** ejecuta tu agente real (con sus herramientas y su conocimiento) usando la versión que elijas para un mensaje. No se promociona nada ni se mueve ninguna etiqueta.

1. **Dónde se ejecuta**: elige el entorno. Producción se muestra pero no se puede elegir (ahí, en su lugar, promocionas), y tampoco un entorno que necesite credenciales. El botón de ejecución nombra el entorno que has elegido.
2. **Qué comparar**: la **versión que vas a probar** y, opcionalmente, otra con la que **compararla**: ambas se ejecutan a la vez, en paralelo.
3. Escribe el mensaje, o pega un **trace id** para cargar el mensaje de una conversación real. Si el trace pertenece a una conversación, los **mensajes anteriores** de la persona aparecen encima; el agente los recibe primero, en la misma conversación, y los vuelve a responder con la versión que estás probando (puedes editarlos, quitarlos o añadir alguno; hace falta que el chat del agente tenga un campo de sesión). La respuesta original se muestra como **Before**, junto a las nuevas.
4. **Run**. Una respuesta solo se señala cuando fue *NOT applied*: el agente respondió sin usar esa versión, así que la respuesta **no** viene de ella. Comprueba que el agente lee el prompt con [`memtrace.prompts`](/es/library/prompts#try-a-version-in-the-real-agent), que tiene `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true` y el `PromptOverrideMiddleware`. El panel también avisa de antemano, con **How to set it up**, cuando ningún agente ha informado de que lea este prompt en ese entorno.

Desde la página de un trace, **Try another prompt version** abre este panel con ese trace cargado, para que puedas reproducir el mismo mensaje con otra versión. Necesita la captura de contenido activada en el agente para conocer el mensaje; si no, escríbelo. Cada run es una conversación nueva con un mensaje.

Ejecutar el agente tiene efectos reales (sus herramientas se ejecutan), así que requiere `prompt:write` y acceso de lectura al agente. Las pruebas quedan marcadas en el trace y **no cuentan** como evidencia de una versión ni para la política de promoción.

## Borradores y cómo corregir un fallo {#drafts-and-fixing-a-failure}

Un **borrador** es una versión pendiente de revisión. Tiene un número, así que puedes **probarlo en el agente real** ([Try it](#try-it-test-a-version-in-the-real-agent)) y **evaluarlo** (una evaluación offline lo pide por número), pero **no recibe ninguna etiqueta**: ningún entorno puede usarlo. Solo una persona con `prompt:write` puede hacer **Publish** (se convierte en una versión normal, que todavía tiene que pasar la [política de promoción](#promotion-policy-evaluate-before-you-promote) para llegar a `pre` o `pro`) o **Discard** (descartarlo). Los borradores muestran la etiqueta *draft* en la lista de versiones y no cuentan como "la última versión" ni al medir cuánto va por detrás producción. El número de un borrador descartado nunca se reutiliza, porque sus traces y evaluaciones lo llevan.

Puedes guardar cualquier edición como borrador con **Save as draft** en el editor, pero la forma principal de crear uno es a partir de un fallo:

1. En un **trace fallido** que leyó su prompt del registro, pulsa **Fix with a prompt change**. O pulsa **Fix a failure** en el prompt: muestra los fallos recientes de ese prompt (últimos 30 días) y eliges uno. Un fallo es un trace con un **paso que falló**, una **puntuación baja de un evaluador**, un **"no" de un revisor** o un **👎 del usuario final**; cada fila dice cuál, y puedes filtrar por motivo. La lista mira los últimos 300 traces del prompt y muestra diez cada vez. ¿Tienes un trace id de otro sitio? Usa **Paste it** bajo la lista.
2. MemTrace muestra **qué falló** (el paso fallido más profundo, no los que solo propagaron el error hacia arriba), qué dijo la persona y qué respondió el agente. El editor parte de **la versión que usó ese trace**, y el motivo se rellena con el fallo.
3. Cambia el texto y pulsa **Save as draft**. El borrador recuerda el fallo: su página muestra para qué era y enlaza al trace.
4. **Test it on this case** ejecuta el agente real con el borrador y con la versión de la que procede, en paralelo, sobre ese mismo mensaje.
5. Si es mejor, haz **Publish**; promociónalo como de costumbre.

¿Prefieres que un modelo redacte la propuesta? El SDK puede preguntar a **tu** LLM con **tu** clave y guardar el resultado aquí como borrador: [`prompts.propose_fix`](/es/library/prompts#propose-a-fix-with-your-own-model). MemTrace no guarda claves de proveedores.

## Fragmentos: texto compartido entre prompts {#fragments-text-shared-between-prompts}

Un **fragmento** es un texto que necesitan varios prompts (tono, política de seguridad, formato de salida). Créalo con **+ New fragment**, en la sección *Fragments* de la lista de Prompts (o desde el estado vacío). El formulario muestra las `{{variables}}` que trae su texto y cómo lo usará un prompt; tiene versiones, etiquetas e historial como un prompt, pero no se despliega en un agente. Un prompt lo usa desde el panel **Fragments** que está junto al texto, tanto al crear un prompt como al editarlo (elige el fragmento, luego *Follow tag pro* o *Pin to v5*, revisa la vista previa y las variables que añade, y pulsa **Insert** para añadirlo en el cursor), o escribiendo, en cualquier punto de su texto:

```text
{{> tone@pro}}     the version the tag "pro" of the fragment "tone" points to
{{> tone@3}}       version 3 of "tone"
```

La referencia es **obligatoria** (una inclusión sin `@tag` o `@number` se rechaza). Al guardar, MemTrace **resuelve la inclusión y la fija a la versión exacta que ha encontrado**. Tu agente recibe el texto final, ya unido, así que no cambia nada en la forma de leer prompts y no hay latencia extra. Por tanto, una versión siempre significa el mismo texto: editar un fragmento más tarde **nunca** cambia una versión que ya existe, y su evidencia y sus evaluaciones siguen siendo válidas.

- El editor tiene dos vistas: **Code** (el Markdown editable) y **Rendered** (el Markdown ya formateado, con cada fragmento incluido tal y como lo recibirá el agente; un fragmento que no existe o que no tiene una versión publicada se señala).
- Un prompt muestra lo que escribió (**Source**) o lo que recibe el agente (**Resolved**), y una tarjeta **Includes** con cada fragmento y la versión a la que está fijado.
- Cuando una etiqueta ha avanzado, la tarjeta dice *now v4* y ofrece **Rebuild with the current fragments**. Eso guarda un **borrador** para revisar, probar y publicar; nunca se publica por ti. Una referencia por número nunca se queda desactualizada.
- En un fragmento, **Used by** enumera los prompts que lo incluyen en su última versión y cuáles van por detrás. Un aviso arriba advierte cuando algunos van por detrás, y **Prepare drafts for N prompts** lo hace para todos a la vez, saltándose los que no puedes escribir.

Límites: un fragmento no puede incluir otro fragmento; solo se pueden incluir versiones publicadas; como máximo 20 fragmentos distintos por versión. Las `{{variables}}` del fragmento pasan a ser variables del prompt.

## Mapa de dependencias de toda la lista {#dependency-map-of-the-whole-list}

Debajo de la tabla de **Prompts**, el **Dependency map** muestra cada fragmento (izquierda) y los prompts que lo incluyen (derecha). Cada cable lleva la referencia y la versión a la que está fijado (`@pro · pinned to v1`); se vuelve ámbar con *now vN* cuando el fragmento ha avanzado, y un fragmento que ningún prompt incluye aparece con línea discontinua y marcado como *Unused*. Pasa el ratón por un nodo para resaltar sus conexiones; haz clic para abrirlo. Solo aparece cuando tienes al menos un fragmento, y lee la última versión publicada de cada prompt, igual que **Used by**.

## Dependencias e impacto {#dependencies-and-impact}

El mapa **Dependencies**, plegado en la pestaña **Prompt**, responde a "¿qué está conectado a este prompt?":

- **Agentes que lo leen**, y qué *informa que está sirviendo* cada uno en cada entorno (la etiqueta que sigue o la versión fija que pidió, y cuándo se le vio por última vez). Un agente vinculado que no usa [`memtrace.prompts`](/es/library/prompts) muestra *has not reported reading it yet*.
- **Evaluado con**: el dataset y el número de runs de su [política de promoción](#promotion-policy-evaluate-before-you-promote), o una nota de que no tiene ninguna.
- **Fragmentos que incluye**, fijados a qué versión (y *now vN* cuando la etiqueta ha avanzado); en un fragmento, **los prompts que lo incluyen**.

Cuando promocionas, la confirmación muestra **Who receives it** antes de que pulses el botón: los agentes que siguen esa etiqueta con `v3 → v4`, cuántos usan una versión fija y no lo notarán y, en un fragmento, qué prompts lo incluyen a través de esa etiqueta (conservan su texto y aparecen como *behind* hasta que se reconstruyan). Es solo informativo: lo que puede bloquear una promoción sigue siendo la política.

Lo que informan los agentes es tan reciente como su última comprobación (unos minutos); un agente al que no se ve desde hace 7 días desaparece de la lista.
