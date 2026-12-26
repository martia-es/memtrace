# Dashboard

El dashboard organiza lo que han hecho tus agentes como una jerarquía: **conversations → traces → spans**. Está pensado para que alguien de negocio pueda ver de un vistazo cómo va un asistente, y para que un ingeniero pueda abrir la misma pantalla y bajar hasta el span exacto.

## Visita guiada {#guided-tour}

La primera vez que abres el dashboard, una visita breve te guía por el menú, abriendo cada pantalla y explicando para qué sirve. Solo ves las pantallas que permite tu rol. Si tu agente todavía no ha enviado ningún trace y puedes crear claves de API, empieza mostrándote cómo conectarlo. Puedes saltártela en cualquier momento y volver a verla desde **Show tutorial** en tu menú de usuario.

## Navegación {#navigation}

La barra lateral agrupa sus entradas según lo que quieres hacer, bajo tres pequeños encabezados, además de **Workspace** y **Settings** en la parte inferior:

| Encabezado | Entrada | Para qué sirve |
|---|---|---|
| **Observe** | **Overview** | Cómo va el asistente ahora mismo y qué necesita atención |
| | **Conversations** | Explorar y leer lo que han hecho tus asistentes |
| | **Analytics** | Profundizar: [**Learning**](/es/library/mem#learning-in-the-dashboard) y **Reports** |
| **Watch** | **Alerts & budget** | Reglas que te avisan, el presupuesto mensual de coste y lo que ha saltado |
| **Improve** | **Review** | Tu bandeja de conversaciones pendientes de revisión humana |
| | **Prompts** | Versiones de tus prompts y dónde se ejecuta cada una |
| | **Evaluations** | **Datasets**, sus **Runs** y las **Quality trends** |
| **Workspace** | **Assistants**, **Model pricing** | Catálogo de asistentes y puntuación de precio y calidad por modelo, consulta [Precios y calidad de los modelos](/es/platform/model-pricing) |

El selector de **experiment** en la parte superior de la barra lateral cambia entre los agentes a los que tienes acceso. El distintivo junto a **Review** es el número de elementos pendientes de revisión.

**Settings** sustituye la barra lateral por las secciones de tu organización en lugar de abrir pestañas: **Experiments** y **Members** (Workspace), **Approvals** y **Data protection** (Governance), y **Partners**, **Identity** y **Appearance** (Organization). Solo un `org_admin` las ve todas; los demás ven **Experiments**. La barra lateral entra deslizándose con una etiqueta **Organization settings** sobre el nombre de la organización para que sepas que has salido del menú normal; **Back to app**, arriba, te devuelve a él.

## Conversaciones {#conversations}

Por defecto, la lista muestra una fila por conversación: los traces que comparten el mismo id de conversación (consulta [Conversaciones](/es/library/conversations)) se agrupan. Cambia a **Traces** para ver cada run de tu agente en su propia fila. Usa el cuadro de búsqueda para encontrar conversaciones (o traces) por el texto de la entrada o la salida capturadas; necesita que esté activada la captura del contenido de los mensajes. Cada conversación ocupa una línea, con sus columnas: **Turns** (cuántos traces agrupa), **First input**, **Last output**, **Conversation** (su id), **Last error**, **Last activity**, **Latency**, **Tokens**, **Cost**, **Status**, **Prompt**, **Harness**, **Note** (anotaciones) y **Feedback**. La tabla es más ancha que la pantalla, así que se desplaza en horizontal mientras Turns y First input permanecen fijas. **Latency** se pone en rojo cuando una conversación acumula 5 segundos o más de tiempo activo. **First input** es lo primero que preguntó el usuario y **Last output** es la última respuesta que dio el asistente, ambas recortadas a una línea; necesitan que esté activada la captura del contenido de los mensajes (un mensaje detenido por un guardrail también cuenta: ves lo que escribió el usuario y la respuesta del guardrail), y muestran un guion cuando el agente no los registró o cuando la llamada al modelo falló antes de responder. Cuando algo ha ido mal, **Last error** muestra una frase de una línea en lenguaje sencillo: es roja cuando la respuesta falló (*The answer failed: the tool get_coordinates returned an error*) y ámbar cuando algo fue mal pero el agente respondió igualmente o un guardrail detuvo el mensaje. Procede de reglas fijas sobre los pasos de la conversación, sin IA de por medio. El cuadro de búsqueda ocupa el ancho de la página; su menú **in …** elige dónde busca: **Anywhere**, solo en la **Input**, solo en la **Output** o solo en los **Errors**. Debajo, los totales del intervalo (conversaciones, traces, latencia p95, tasa de error y tokens) aparecen en una línea **Stats**, y un panel de filtros a la izquierda (**Hide filters** lo cierra, y tu elección se recuerda en el navegador) tiene **With errors**, un mínimo y un máximo para **Latency** (segundos), **Tokens**, **Cost** (USD) y **Turns**, la **Code version** y el **Harness**. Pulsa Enter o sal de un cuadro para aplicarlo. Los filtros se combinan con AND y viven en la URL para que puedas compartir la vista; **Reset** los borra todos. Un filtro de un enlace que no tiene cuadro en el panel aparece como un chip en el que puedes hacer clic para quitarlo. Haz clic en la cabecera **Turns**, **Last activity**, **Latency**, **Tokens** o **Cost** para ordenar por ella (vuelve a hacer clic para invertir el orden), y usa **Columns** para ocultar las columnas que no necesites; la elección se recuerda en tu navegador. Cuando no aparece nada, la página te dice por qué: si los filtros lo están ocultando todo, ofrece **Clear filters**; si el intervalo está sencillamente vacío, sugiere intervalos más amplios, y una guía plegada **Connect your agent** (abierta por defecto a partir de 7 días) te acompaña para enviar tus primeros traces.

Para **comparar dos traces**, cambia a **Traces**, marca exactamente dos filas y pulsa **Compare**. Ambos se abren uno al lado del otro (A es el más antiguo) con su árbol de pasos, entrada y salida. B muestra cómo cambian la latencia, los tokens y el coste respecto a A, y los pasos que solo tiene uno de ellos se marcan como **Only in A** u **Only in B**. **Swap A / B** invierte la comparación, y la dirección de la página se puede compartir tal cual. Para comparar se necesita el rol técnico.

- **Filtros de traces.** En la vista Traces, el panel tiene **With errors** y **Slow (≥ 5 s)** en lugar de los cuadros de mínimo y máximo. El intervalo de tiempo y el botón **Live / Paused** están encima de la lista.
- **Live / Paused.** El botón junto al intervalo de tiempo está en **Live** por defecto: el servidor avisa a la página cuando llegan datos nuevos, así que los traces y las conversaciones nuevas aparecen en un par de segundos y las cifras de arriba se actualizan como mucho cada 5 s. Elige **Paused** para mantener la vista quieta mientras lees algo, y **Refresh now** para cargar lo nuevo. Si la conexión en directo está bloqueada o caída, el botón muestra **Live · slow** y la página comprueba cada 30 s hasta que se reconecta. Tu elección se recuerda en ese navegador.
- **Filas legibles.** Cada conversación recibe como nombre el primer mensaje del usuario (el id queda debajo) y muestra su coste. Si el agente no capturó contenido, el nombre es el id y el coste solo aparece cuando el modelo tiene un precio conocido.
- **Traces por conversación.** Junto a cada nombre, una etiqueta como **3 traces** indica cuántos runs agrupa la fila. Las filas que agrupan más de uno parecen una pila de hojas.
- **Panel de conversación.** Haz clic en una fila para leerla en un panel a la derecha sin salir de la lista; cubre la página y se cierra con ✕, Esc o un clic fuera. Todo lo que necesitas está en él, así que no hay una página aparte a pantalla completa (los enlaces antiguos a una conversación abren la lista con el panel ya abierto, y la URL conserva lo que estabas viendo). Funciona con una conversación o, en la vista Traces, con un único trace. Consulta [Leer una conversación](#reading-a-conversation).
- **Panel redimensionable.** Arrastra el borde izquierdo del panel para hacerlo más ancho (o ponle el foco y usa las flechas izquierda/derecha); haz doble clic en el borde para volver al ancho por defecto. El ancho se recuerda en tu navegador.
- **Línea de tiempo bajo cada respuesta.** Debajo de cada respuesta del asistente, una línea fina muestra en qué se fue el tiempo de ese turno, como pasos secuenciales: guardrails, llamadas al modelo, herramientas. Cada paso es tan ancho como su duración, con su nombre y su tiempo debajo; pasa el ratón por un paso para ver los detalles. Haz clic en la línea (o en la cabecera **Timeline**) para desplegarla en los pasos con lo que se ejecutó dentro de cada uno —por ejemplo, las comprobaciones de un guardrail—, un eje de tiempo y el paso más lento resaltado. **Open in trace** salta al trace completo. Los spans envoltorio, como el run del agente, se atraviesan, y un guardrail cuenta como un solo paso cuando su nombre o `step_type` contiene `guardrail` (consulta [Trazar pasos](/es/library/tracing)).

### Leer una conversación {#reading-a-conversation}

Una conversación está formada por **threads**, uno por cada run de tu agente (un trace). El panel se adapta a cuántos tiene:

- **Un solo thread.** Un selector **View** en la parte superior (**Technical** o **Business**). *Technical* muestra el árbol completo de spans a la izquierda y el span que elijas a la derecha (entrada, salida, atributos). *Business* se lee como un chat titulado con la primera pregunta, sin ids, modelos, costes ni datos en bruto. Debajo de cada respuesta dice en palabras sencillas qué se hizo (**See how it was made** abre el detalle) y, si tu rol puede anotar, pregunta **Was this a good answer?**: tu 👍/👎 (con un motivo opcional) se guarda como feedback sobre esa respuesta.
- **Varios threads.** Siempre ves la conversación entera, thread tras thread. Puedes seguir alternando entre **Technical** y **Business**; en Technical, una tira de barras (una por thread; la altura es su duración, ámbar es lento y rojo es un fallo) aparece encima del thread abierto. Haz clic en una barra, usa los botones ‹ › o las flechas del teclado para cambiar de thread; el thread muestra la pregunta que hizo el usuario, sus cifras y su árbol de spans, y al elegir un span lo inspeccionas a la derecha. Un thread cuenta como lento cuando dura más que el 90% de los threads de la conversación (a partir de 5 threads). Con muchos threads, la tira se desplaza en horizontal.
- **Solo acceso de negocio.** Si tu rol no puede leer el trace técnico, solo tienes la vista Business.

Los botones de la parte superior actúan sobre el último thread de la conversación: **Annotate**, **Add to queue** y, en la vista Technical, **Add to dataset**. La cabecera compacta lo reúne todo en dos filas: la barra de título con esos botones, y una fila con el selector **View**, los prompts y el commit que usó el último thread (vista Technical, con **Try another prompt version** y **Fix with a prompt change** cuando leyó su prompt de MemTrace), chips para sus etiquetas humanas, evaluaciones y colas de revisión (**Show** abre el detalle debajo) y el resumen de una línea (threads, latencia, tokens, coste; los spans fallidos, sandboxes y permisos denegados solo cuando los hay, con los fallos en rojo; pasa el ratón por un icono para ver su nombre). La pregunta del usuario no se repite como título: ya está en el thread. Arrastra el borde izquierdo del panel para hacerlo tan ancho como la ventana; recuerda el ancho. En la vista Technical, arrastra la barra entre las mitades izquierda y derecha (o ponle el foco y usa ← →) para dar más espacio a un lado u otro; haz doble clic para restablecerla, y recuerda el reparto. Una tira con los 👍/👎 de los usuarios finales queda bajo la cabecera. Un trace que todavía se está exportando se actualiza solo. Los enlaces antiguos a un único trace (`/traces/<id>`) abren la lista Traces con ese trace en el panel.

### Seleccionar varios a la vez {#selecting-several-at-once}

Tanto la lista Conversations como la lista Traces tienen una casilla en cada fila; la de la cabecera selecciona todas las filas cargadas (hasta 100 en total). Aparece una barra con el recuento y tres acciones: **Add to dataset**, **Add to queue** y **Clear**. Marcar una fila no abre el panel lateral.

- Desde Conversations, el diálogo lista los threads de cada conversación seleccionada, todos marcados, para que puedas desmarcar los que no quieras.
- **Add to queue** envía esos traces a la cola que elijas; los que ya estén en ella se cuentan como duplicados.
- **Add to dataset** copia la entrada de cada trace y deja vacía la salida esperada, salvo que marques *Use the agent's answer as the expected output*. Crea una única versión nueva del dataset y te dice cuántos traces se han omitido (ya estaban en el dataset o no tenían contenido guardado). Completa las salidas esperadas más tarde en el dataset.

## Traces {#traces}

Un trace es un run de tu agente. La lista Traces muestra el span raíz, una vista previa de la entrada y la salida, la hora de inicio, la duración, los tokens, el estado y la conversación a la que pertenece. Si el run falló antes de que el agente produjera una respuesta (por ejemplo, la llamada al modelo devolvió un error de cuota después de que ya se hubiera ejecutado una herramienta), la columna Output muestra el mensaje de error en rojo en lugar del resultado de la herramienta.

Un trace tiene dos pestañas:

- **Conversation** lee los mensajes como un chat: lo que preguntó el usuario y lo que respondió el asistente, sin ids ni JSON en bruto. Entre ambos, **How the answer was built** lista los pasos que hay detrás de la respuesta: los guardrails que superó, los fragmentos que recuperó de la base de conocimiento (con su fuente y puntuación, y un aviso *Low match* por debajo de 0.5), las herramientas a las que llamó (qué pidió y qué devolvieron, o qué falló) y la respuesta que escribió. Las recuperaciones, las herramientas y los pasos fallidos empiezan abiertos; **Expand all** abre el resto. Si puedes ver el trace técnico, cada paso enlaza con su span mediante **Open in technical trace**. El texto de los fragmentos y los datos de las herramientas solo aparecen cuando la [captura de contenido](/es/library/configuration#privacy-and-content-capture) está activada.
- **Technical trace** es el árbol de spans con sus tiempos y, al lado, la entrada, la salida y los metadatos del span seleccionado. Es la opción por defecto. Una tira superior resume el trace (spans, llamadas al modelo con tokens y coste, herramientas, guardrails, errores) y señala el **paso más lento**. Los chips filtran el árbol por un tipo de paso (llamadas al modelo, herramientas, recuperación, guardrails o errores), y **Group guardrails** pliega las comprobaciones de cada guardrail en una fila. Una recuperación muestra cada documento devuelto en su propia tarjeta, con su nombre (el `title` o `name` de sus metadatos y, si no, la fuente), contenido, puntuación y metadatos cuando el trace los tiene. Los argumentos y el resultado de una herramienta se muestran como una tabla (una lista de objetos se convierte en una pequeña tabla); cambia el panel a **JSON** para ver los datos en bruto.

**Annotate**, **Add to queue** y **Add to dataset** están disponibles en la cabecera.

Si las personas que usan tu agente votaron 👍/👎 sobre la respuesta (consulta [Feedback de usuarios](/es/library/feedback)), una tira de color bajo la cabecera muestra los votos y sus comentarios: verde cuando ganan los 👍, roja cuando ganan los 👎. Un distintivo te dice si los usuarios coinciden con tus revisores; **Disagrees with the reviewers** es el caso más interesante, porque puede significar que tu rúbrica de revisión pasa por alto lo que les importa a los usuarios. Las listas Traces y Conversations tienen una columna **User feedback**, y el Summary muestra **User satisfaction** (% de 👍) con elementos *Needs attention* para los 👎 y para esas discrepancias.

## Spans {#spans}

Cada span es un paso: una llamada a un LLM, una herramienta, un retriever o un agente. Los spans tienen un color según su tipo, y un span de LLM muestra el modelo, el proveedor, el número de tokens, el motivo de finalización y, si se capturaron, los mensajes. Los errores muestran el mensaje de estado.

## Overview {#overview}

La barra lateral agrupa sus páginas en submenús. **Overview** es la página de resumen; **Analytics** abre **Learning** y **Reports**; cada una es una página propia con su propio enlace, así que puedes guardarla en marcadores o compartirla. El intervalo de tiempo se aplica a todas: desde 15 minutos hasta **1 año** (preajustes de 15 min, 1 h, 6 h, 24 h, 7 d, 30 d, 90 d y 1 y, o un intervalo personalizado de hasta 365 días). El intervalo que elijas se mantiene mientras te mueves entre páginas, cambias de experiment o vas a otra sección, hasta que lo cambies o cierres la pestaña del navegador. Los traces anteriores al [periodo de retención](data-protection#how-long-traces-are-kept) del agente ya no existen, así que un intervalo más largo solo muestra lo que se conserva. En **Errors**, la comparación con el periodo anterior se oculta cuando ese periodo es anterior a la retención.

### Summary {#summary}

Empieza con una valoración clara del estado ("Your assistant is healthy", "Some executions are failing" o "Your assistant needs attention") y una tarjeta por cada cifra clave, cada una con una pequeña tendencia: conversaciones, tasa de éxito, tiempo de respuesta p95, errores y coste. Con menos de 20 ejecuciones en el intervalo, el aviso dice "Small sample" en lugar de emitir un veredicto y las líneas de tendencia se ocultan, porque un porcentaje sobre un puñado de runs dice poco.

Para intervalos de más de unos dos días y medio, Overview y Errors se construyen a partir de totales por hora preparados de antemano, así que los intervalos largos cargan rápido. Los datos nuevos siguen apareciendo en la siguiente actualización (la API comparte los resultados recientes entre las personas que miran el mismo proyecto, así que una cifra puede tener unos segundos de antigüedad). En esos intervalos, cada punto del gráfico abarca horas completas y los percentiles del tiempo de respuesta son estimaciones cercanas (con un margen de en torno al 2 %); los recuentos, tokens y costes son exactos.

### Objetivos {#goals}

Un objetivo es un límite que eliges para los **errores**, el **tiempo de respuesta p95** o el **coste**. La tarjeta correspondiente muestra una luz junto a su nombre: verde **On track**, ámbar **Close** (90 % del límite o más) o roja **Over goal**, y una línea con el límite, por ejemplo "Goal under 3 % · now 7 % (24 hours)". La luz mira siempre las últimas 24 horas, sea cual sea el intervalo que hayas elegido, así que el número de la tarjeta y el de la línea del objetivo pueden diferir. Haz clic en la línea para abrir [Alertas](/es/platform/alerts).

Los objetivos no son una función aparte: los de errores y tiempo de respuesta son [alertas](/es/platform/alerts) sobre la tasa de error y la latencia, y el de coste es el presupuesto mensual de coste. Si cambias uno, cambias el otro.

La primera vez que abres un agente sin objetivos, la página ofrece **Turn on starter goals**: errores por debajo del 3 % y tiempo de respuesta p95 por debajo de 5 s en las últimas 24 horas. El coste necesita un presupuesto mensual, que solo tú puedes elegir. Necesitas el permiso `alert:manage` para activar los objetivos; sin él, solo ves las luces cuando alguien los ha definido.

Junto al gráfico **Activity** (conversaciones, errores y latencia p95 a lo largo del intervalo) está **Needs attention**.

Lista lo que merece la pena mirar, cada cosa con una acción directa: ejecuciones que terminaron con errores, herramientas que fallan en al menos el 2% de sus llamadas, traces que un revisor valoró mal (un "No" en una etiqueta sí/no, o una puntuación por debajo de la mitad de su rango) y elementos pendientes de revisión. Cuando nada necesita atención, lo dice.

Una vez que el agente tiene algo de gasto este mes, debajo aparece **Spend this month**: el gasto acumulado del mes natural, la línea del presupuesto y una proyección punteada hasta final de mes, con el día en que el ritmo actual superaría el presupuesto. Pasa el ratón por un día para ver lo que se gastó ese día y el total acumulado; mientras el mes no tenga gasto, la tarjeta muestra solo las cifras, sin gráfico. Siempre abarca el mes completo, sea cual sea el intervalo que hayas elegido, porque el presupuesto es mensual. La proyección es la misma que envía el correo de previsión (empieza el tercer día), y la tarjeta dice si estás **On track**, **Forecast over budget** o **Exceeded** (**No budget set** cuando no hay ninguno). Al lado, **Where it goes** reparte ese gasto por usuario, versión de prompt o entorno; los usuarios necesitan [`memtrace.user(...)`](/es/library/users) en el agente. Con un [presupuesto mensual de coste](/es/platform/alerts#monthly-cost-budget), la tarjeta también dibuja la línea del presupuesto y dice si vas bien; sin él, muestra solo el gasto y la previsión, y ofrece **Set a budget →** a cualquiera con el permiso `alert:manage`. El coste diario se mantiene al día para cada agente activo, actualizado aproximadamente cada media hora.

En la parte inferior, tres tarjetas: **Models** (latencia p95 y coste por modelo), **Human review quality** (puntuación media de los revisores por criterio, a partir de las colas de revisión completadas; visible para los perfiles técnicos) y **Latest evaluation runs** (los runs más recientes con el resultado de su primer evaluador).

Debajo, cuando algo ha fallado, **What is going wrong** explica los fallos por causa en lenguaje sencillo, sin leer traces: *AI provider usage limit reached*, *A service took too long to respond*, *An external service was unavailable*, *Access or credentials problem*, *Conversation too long for the model*, *Answer blocked by safety filters*, etc. Cada causa muestra a cuántas conversaciones afecta (y qué proporción del total), cuándo ocurrió por última vez, qué herramientas o modelos intervienen y si ha crecido o disminuido respecto al periodo anterior de la misma duración. Haz clic en una causa para ver qué significa, qué hacer y a quién preguntar, además del detalle técnico para tus compañeros técnicos. Los fallos que no coinciden con ninguna causa conocida aparecen como *A tool failed for an unrecognised reason*; el equipo técnico puede usar el detalle para añadir una regla para ellos. Solo se cuenta el paso fallido más profundo de cada ejecución, así que una herramienta rota no se vuelve a contar en los pasos que la contienen. No interviene ninguna IA: las causas salen de un conjunto fijo de reglas.

### Informes {#reports}

Un informe reúne tus gráficos, y tus propias notas, en una vista con nombre. Abre **Analytics → Reports** y haz clic en **+ New report** para crear uno. Cada informe tiene su propia página, que también ve cualquier compañero con acceso a este experiment (los gráficos guardados se comparten del mismo modo).

Haz clic en **Edit layout**. Cada sección es un recuadro con su propio botón **+ Add block**:

| Bloque | Qué muestra |
|---|---|
| **Chart** | Un gráfico nuevo, o uno que hayas guardado antes |
| **KPI** | Un número grande: uno nuevo, o un gráfico guardado de tipo *number* |
| **Text** | Notas o conclusiones, con Markdown básico: `# subtitles`, `**bold**`, `*italic*`, listas y enlaces |

- **Chart** y **KPI** abren un panel lateral. **Create new** va en tres pasos (parte de una pregunta, ajústalo, revísalo y ponle nombre; consulta [Gráficos en un informe](#charts-in-a-report)) y **Save and add** lo coloca en la sección; el gráfico queda guardado, aunque después canceles los cambios del informe. **Saved** elige uno existente. Un KPI es una sola cifra, así que no tiene **Split by** y solo ofrece preguntas que se responden con un número. Arrastra el borde izquierdo del panel para hacerlo más ancho o más estrecho.
- **+ Add section**, abajo, añade una sección. Su título, editado en el propio sitio, la separa del resto del informe como un encabezado grande.
- Los bloques nuevos ocupan el primer hueco libre, así que los KPI se alinean en una fila y los gráficos se colocan de dos en dos. Arrástralos y redimensiónalos con libertad; para enviar uno a otra sección o pestaña, usa su botón **Move to**.
- **+ Tab** divide el informe en varias vistas; el lápiz que hay al lado (o un doble clic en una pestaña) la renombra en el propio sitio. La barra de pestañas solo aparece cuando hay más de una pestaña o la única tiene nombre; la pestaña en la que estás forma parte de la dirección de la página, así que puedes compartirla.
- Al borrar un gráfico guardado se eliminan sus bloques de todos los informes.

En el informe, cada KPI muestra su tendencia en el periodo seleccionado y cómo ha cambiado respecto al anterior (en los KPI de al menos tres filas de alto). Un donut muestra el total en el centro y una tabla con cada parte; los porcentajes aparecen solo en recuentos y totales.

**Save layout** confirma los cambios; **Cancel** los descarta.

Para borrar un informe, abre el menú **⋯** de su tarjeta en la lista, o haz clic en **Delete** dentro del informe (también mientras editas). Pide confirmación; tus gráficos guardados se conservan.

**Send by email** envía el informe a todas las personas que indiques, con su diseño, para el periodo seleccionado en pantalla y recalculado en el momento del envío. Un correo no tiene pestañas clicables, así que todas las pestañas van una debajo de otra; cada bloque ocupa todo el ancho (los KPI consecutivos comparten fila) y las pestañas vacías se omiten. Las cifras de los KPI, las tablas, el texto y los gráficos de barras son texto real (un gráfico circular se muestra como barras con la proporción de cada parte sobre el total); los gráficos de líneas y de área viajan dentro del mensaje como imágenes. Un botón en la parte superior abre el informe en vivo. Siempre usa el tema claro y está escrito en español. No hay PDF adjunto.

### Gráficos en un informe {#charts-in-a-report}

Los gráficos se crean desde un informe (**+ Add block → Chart** o **KPI → Create new**), con un constructor de gráficos sobre lo que hace tu asistente: llamadas al modelo, llamadas a herramientas y tus propios [pasos personalizados](/es/library/tracing#custom-step-trees-fine-grained-non-llm-steps). Nunca hace falta escribir una consulta, y usa nombres sencillos (por ejemplo, "Model calls" o "Tool calls") en lugar de técnicos.

**Parte de una pregunta.** Lo primero que ves es una lista de preguntas como "Which tools fail the most?" o "How many model calls do I make each day?", cada una con la cantidad de datos en la que se basa. Al elegir una, el gráfico se rellena por ti. Solo aparecen cuando tus traces contienen los datos que necesitan, y cada paso personalizado que hayas instrumentado tiene sus propias preguntas de "con qué frecuencia ocurre / falla". En cuanto empiezas a construir, las preguntas se reducen a una fila de píldoras para que puedas cambiar en cualquier momento.

O constrúyelo desde el panel de la izquierda, con el resultado a la derecha. Los cuatro controles son filas cerradas que muestran su valor actual (por ejemplo, **Measured as… How many times**); haz clic en una fila para cambiarlo. El gráfico permanece a la vista mientras te desplazas.

1. **I want to see…**: elige qué ocurrió (se encuentra en tus traces para el intervalo de tiempo seleccionado, con cuántas veces ocurrió). Elige varios para compararlos en un mismo gráfico, por ejemplo tu guardrail de entrada y tus llamadas a herramientas: obtienes una línea o barra por paso, todas medidas de la misma forma. Dividir por un detalle y las condiciones **Only when…** se aplican a un solo paso, así que vuelven a estar disponibles cuando eliges solo uno. **Measured as…**: cuántas veces, cuánto tarda (en promedio o en el 5% más lento), el % que falla o, cuando el paso lleva números, el **total**, la **media**, el **mínimo** o el **máximo** de uno de ellos (consulta [Medir un número](#measuring-a-number)). Opcionalmente, usa **split by** con un detalle como la herramienta o el modelo; la lista ofrece los detalles por los que tiene sentido agrupar y oculta el resto (consulta [Qué detalles se ofrecen](#which-details-are-offered)), que **Show more details** recupera. Añade condiciones **Only when…** para restringirlo a ciertos valores de un detalle.
2. **See it**: el gráfico se actualiza a medida que avanzas. Elige entre evolución en el tiempo, barras, circular, área, un único número o una tabla en el selector que hay encima del gráfico; se te sugiere uno, y una frase bajo el nombre describe exactamente qué muestra el gráfico.
3. **Save it**: el nombre se te sugiere; edítalo en la parte superior del gráfico y haz clic en **Save and add**. El gráfico pasa a la sección y se conserva en **Saved**, así que cualquier informe puede usarlo.

**Borra un gráfico guardado** con la papelera que tiene al lado en **Saved**. Tras confirmar, desaparece de todos los informes que lo usan y las alertas sobre él dejan de medir. Esto no se puede deshacer.

**Renombrar cosas.** Los nombres vienen del código de tu agente, así que un paso llamado `input_guardrail` se muestra como "Input guardrail". Si tu equipo lo llama de otra manera, puedes cambiarlo en tres sitios, y todos editan los mismos nombres:

- **Directamente en el paso.** Cada paso de **I want to see…** tiene un pequeño lápiz. Haz clic en él, escribe el nombre y pulsa Enter (Esc cancela; si lo dejas vacío, vuelve al nombre automático). Un paso con un nombre tuyo tiene un contorno discontinuo.
- **Customize names**, el botón bajo los cuatro controles: una ventana con todos los pasos y detalles, para que puedas renombrar varios sin salir del constructor.
- **Alerts & budget**: las alertas del agente, el presupuesto mensual de coste y lo que ha saltado; la campana de arriba a la derecha cuenta lo que está activo ahora. Consulta [Alertas y presupuestos de coste](/es/platform/alerts).
- **Analytics › Data catalog** (en la barra lateral): los mismos nombres en una página completa. Elige un paso o un detalle en la lista de la izquierda (pestañas **Steps** y **Attributes**, con un cuadro de búsqueda) y edítalo a la derecha, donde también ves con qué frecuencia se ha visto, qué gráficos guardados lo usan y, para los detalles, algunos valores de ejemplo. Pulsa **Save** para conservar un cambio; uno sin guardar aparece marcado como **Not saved** en la lista, y **Discard** lo descarta. Sin el permiso `catalog:manage` puedes mirar, pero no cambiar nada.

En la lista, escribe el nombre que quieras para cada paso y cada detalle (los ocultos quedan fuera hasta que marques **Show hidden details**). El campo muestra el nombre automático hasta que escribas el tuyo; vacíalo, o pulsa **Reset**, para volver atrás. Un nombre nuevo se aplica en todas partes a la vez: el constructor, sus preguntas, la frase bajo el gráfico, los gráficos guardados y los [informes](#reports), incluidos los gráficos que guardaste antes de renombrar, porque recuerdan la clave técnica y no el nombre. Dos pasos (o dos detalles) no pueden compartir nombre. Los nombres pertenecen al experiment, así que los ve todo el que lo abre. Necesitas el permiso `catalog:manage`, que tienen los roles `technical` y `business`.

#### Medir un número {#measuring-a-number}

Si tu agente registra un número en un paso —el total de un pedido, una valoración, los artículos de una cesta, los tokens de una llamada al modelo—, puedes sumarlo o hacer su media sin escribir una consulta. Elige un solo paso; cuando tiene números, **Measured as…** ofrece además **Total of a number**, **Average of a number**, **Lowest value of a number** y **Highest value of a number**. Elige uno y después **Of which number?** (se propone el primero). El gráfico dice "Total of order total in tool calls", puedes seguir dividiendo por un detalle o añadiendo condiciones **Only when…**, y los números aparecen tal como son, con hasta dos decimales y sin unidad.

- Solo se ofrecen los **números** de los pasos. Un identificador que resulte ser numérico (`customer_id`) no: sumar ids no significa nada. Los recuentos de tokens se ofrecen aunque sean detalles técnicos, igual que una valoración de 1 a 5.
- Solo participan los spans que llevan un número real: un valor vacío, un texto o un span sin ese detalle se ignora. "How many times" sigue contando todos los spans.
- Un número pertenece a un solo paso, así que al elegir un segundo paso se vuelve a contar.
- Cuando una cifra como un total sube, el gráfico no la marca como buena o mala: solo se juzgan los tiempos y los fallos.
- Un gráfico guardado recuerda el número que mide, y los nombres que diste en el catálogo se le aplican. Los gráficos guardados antes de que existiera esto siguen funcionando sin cambios.
- En el correo del informe, un KPI es una sola cifra para el periodo: los recuentos y totales se suman, el mínimo y el máximo toman el mínimo y el máximo, y las medias, los tiempos y las tasas de fallo se promedian.

#### Qué detalles se ofrecen {#which-details-are-offered}

MemTrace mira los valores de cada detalle en el periodo seleccionado y decide, con reglas fijas y sin IA, qué ofrecer cuando divides o filtras:

| Parece… | Ejemplo | En la lista |
|---|---|---|
| **Una categoría**: unos pocos valores distintos | herramienta, ciudad, modelo | Se ofrece |
| **Un número**: muchos valores distintos que son números | total del pedido, artículos | Se ofrece |
| **Un identificador**: distinto en casi todos los pasos, o con nombre de id | `customer_id`, uuid, hash | Oculto: un gráfico tendría una barra por valor |
| **Texto libre**: valores largos | un mensaje del usuario | Oculto |
| **Técnico**: detalle de instrumentación | `memtrace.*`, recuentos de tokens | Oculto |

**Show N more details** muestra los ocultos; un detalle que ya hayas elegido sigue visible. Para decidirlo tú, abre **Customize names** o la página **Data catalog**: cada detalle muestra qué parece, cuántos valores distintos tiene y, si está oculto, por qué. Su selector ofrece **Automatic**, **Always show** y **Always hide**. Tu elección prevalece sobre la automática, se aplica a todo el experiment y necesita el permiso `catalog:manage`. Una valoración de 1 a 5 cuenta como categoría aunque sus valores sean números. **Reset** en un nombre no deshace un **Always show** ni un **Always hide**.

Mientras construyes, el gráfico también muestra la cifra global comparada con el periodo anterior de la misma duración (por ejemplo, "4.9% ▲ +2.3 pts vs previous period"). Cuando divides tasas de fallo o tiempos por un detalle y un valor destaca, un resaltado te dice cuál ("refund_lookup fails 2.3× more than the others").

## Evaluaciones {#evaluations}

**Evaluations** abre **Runs**, todos los runs subidos por el SDK; **Datasets**, los conjuntos versionados de ejemplos con los que se evalúa tu agente; y **Quality trends**, que responde a si tu agente está mejorando o empeorando: un veredicto arriba, una tarjeta por evaluador (última tasa de aprobados, cambio y objetivo), la tasa de aprobados a lo largo de los runs y la lista de runs con la puntuación de cada evaluador. Las flechas comparan por defecto el último run con el anterior; **Compare with** cambia la referencia a la media de los demás runs del intervalo o a un run concreto. Haz clic en un run para abrir su detalle. Para comparar dos runs, márcalos en la lista Runs (solo se pueden comparar runs completados) y elige **Compare runs**: abre **Evaluations → Quality trends → Compare runs**, con el primer run que marcaste como referencia. Consulta [Datasets y evaluaciones offline](/es/platform/evaluation).

## Revisión {#review}

**Review** es una sola pantalla. Se abre con las colas **Assigned to me**, con cuántas conversaciones te están esperando y un botón **Continue reviewing** que salta a la primera cola con trabajo pendiente. Debajo, cada cola muestra su progreso. Dos filtros en la parte superior alternan entre **Assigned to me** y **All queues**, y entre **Active** y **Archived** (las que se han retirado). Los filtros se guardan en la URL, así que puedes compartir o guardar en marcadores una vista. Abre una cola para revisar conversaciones de una en una. También se pueden añadir etiquetas a cualquier trace desde su panel **Annotate**. Consulta [Anotaciones y revisión](/es/platform/annotations).

## Tu foto {#your-photo}

MemTrace muestra tu foto de Google o Microsoft, actualizada cada vez que inicias sesión. Si no hay ninguna, te pide que subas una cada vez que lo abres, hasta que lo hagas.

Para subirla, cambiarla o quitarla, abre tu menú de usuario (abajo a la izquierda) › **My photo**. JPG, PNG o WebP; se recorta en cuadrado. La foto que subas tiene prioridad sobre la de Google o Microsoft. Cualquiera que haya iniciado sesión en tu MemTrace puede verla.

## Idioma {#language}

El dashboard está disponible en inglés y en español. Empieza en el idioma de tu navegador; cámbialo cuando quieras desde el menú de usuario (**Language**) y tu elección se recordará. La interfaz está disponible por completo en ambos idiomas; las fechas y los números siguen el idioma elegido.

## Tema {#theme}

El dashboard admite temas claro y oscuro, que se cambian desde el menú de usuario.

Un `org_admin` puede personalizar la marca del dashboard para toda la organización en **Settings → Organization → Appearance**, con una vista previa en directo:

- **Temas predefinidos** (**Mediterranean**, **Ocean**, **Forest**, **Graphite**) que rellenan colores, esquinas y fuente; ajústalos después si quieres.
- **Color de acento** y **color secundario** (usado para los resaltados).
- **Estilo de las esquinas**: **Default**, **Sharp**, **Soft** o **Round**.
- **Fuente**: **Default**, **System**, **Serif** o **Humanist** (fuentes del sistema, no se descarga nada).
- **Asistente**: el nombre que se muestra en el chat, qué vistas están disponibles y cuál se abre por defecto, además de su **avatar** (JPG, PNG o WebP; se guarda en cuanto lo subes) y un **mensaje de bienvenida** de hasta 200 caracteres que aparece cuando un chat está vacío.
- **Paleta de gráficos**: **Mediterranean**, **Colour-blind safe** o **Sober**.

El logotipo de MemTrace y los colores de spans y estados no cambian. El chat con un asistente usa los mismos colores, esquinas y fuente.

### Vistas del asistente {#assistant-views}

El chat con un asistente (el botón **Talk**) puede mostrarse de tres formas: una **burbuja** flotante, un **panel lateral** que desplaza la página en lugar de taparla, o a **pantalla completa** en una pestaña nueva del navegador. Usa los iconos de la cabecera del chat para alternar entre las vistas que permita tu organización; tu elección se guarda en tu cuenta, así que te sigue a otros navegadores. También puedes fijarla, o volver al valor por defecto de tu organización, desde el menú de usuario (**Preferences**). Al pasar a pantalla completa se conserva la conversación actual.

## Harnesses {#harnesses}

Los agentes de programación y los harnesses de agentes (Weldon, y otros a medida que se conectan) informan de algo más que llamadas al modelo: tareas, aprobaciones, sandboxes y cambios. MemTrace trata una sesión de harness como una conversación, así que aparecen en **Conversations** sin configurar nada más. Una conversación cuenta como conversación de harness cuando sus spans proceden de un harness conocido (`service.name` es `claude-code`, `opencode`, `pi`, `codex` o `weldon`) o llevan atributos `weldon.*`; el harness es el `service.name` de los spans. Los spans de otros harnesses siguen apareciendo como conversaciones, solo que sin la etiqueta Harness. Qué detalles específicos del harness (permisos, sandboxes) veas depende de lo que informe cada harness.

En la lista, la columna **Harness** muestra qué harness produjo cada conversación (un guion cuando ninguno), y cuántas acciones detuvo (*2 denied*: comandos rechazados fuera de un sandbox y resultados de tareas rechazados). Cuando al menos una conversación tiene un harness, aparece un desplegable **Harness** junto al de versión del código que deja solo las conversaciones de ese harness; la elección se guarda en la URL.

### Datos del harness en una conversación {#harness-data-in-a-conversation}

Cuando una conversación procede de un harness, la cabecera de su panel muestra además el nombre del harness, cuántos sandboxes se usaron y cuántos permisos se denegaron. No hay una vista aparte: en **Technical**, elige un span y, debajo de su detalle, **Reported by the harness** lista todo lo que ese span informa fuera del núcleo común (`gen_ai.*`), agrupado por prefijo (`container`, `vcs.ref`, `weldon.sandbox`, `weldon.task`...). El bloque empieza cerrado, como una línea con el número de grupos y campos; ábrelo y después cada grupo para ver sus valores. Los valores que son JSON (como la lista completa de mensajes que informan algunos frameworks) se muestran indentados, con un botón para copiar. Cada harness muestra sus propios campos sin que MemTrace necesite conocerlos de antemano, y el bloque solo aparece cuando el span tiene alguno.

### Preguntas sobre un harness {#questions-about-a-harness}

Cuando un harness envía los atributos que MemTrace conoce (comandos rechazados, el contenedor en el que se ejecutó un comando, la política de red), el constructor de gráficos ofrece preguntas iniciales adicionales: *Which tasks had commands refused?*, *How many commands ran in each sandbox?* y *How open was the network for commands?*. Son gráficos normales: puedes ajustarlos, guardarlos y colocarlos en un informe como cualquier otro, y agrupar por cualquier otro atributo que informe el harness.

### Sandboxes {#sandboxes}

**Sandboxes** (en *Observe*) lista los contenedores aislados donde los harnesses ejecutaron su trabajo: cuáles se crearon, cuáles siguen existiendo y qué se hizo en cada uno. Se listan en una tabla, en páginas de 50: pestañas por estado (cada una con cuántos hay), una búsqueda por sandbox o tarea y **Filters** para el harness, **Denied only** y el orden (última señal, comandos o comandos rechazados). Haz clic en una fila para abrir su consola justo debajo, que muestra en orden lo que hizo el harness: los comandos y los que la persona rechazó. Puedes buscar en su salida, dejar **Errors and denied only**, usar **Copy** para copiar lo que ves y abrir la conversación. Vuelve a hacer clic en la fila para cerrarla.

MemTrace no ve el contenedor; solo sabe lo que informa el harness. Por eso el estado es la **última señal recibida**: *In use* (creado, iniciado o conservado), *Stopped* (el harness lo detuvo) o *No signal* (el harness lo dejó en uso y no ha dicho nada en más de 30 minutos, así que puede que siga vivo, que se haya borrado o que el harness se haya cerrado). Un sandbox eliminado fuera de una sesión no se informa como borrado: se queda en silencio y acaba como *No signal*. Mientras no haya sandboxes, la página muestra en su lugar una guía breve (los tres estados y cómo conectar un harness) y oculta la tabla. Abrir un sandbox muestra los argumentos de sus comandos, así que necesita el mismo permiso que leer spans.

## Versión del código {#code-version}

Cada trace muestra el **commit** del código que lo produjo: en la cabecera del panel de conversación (vista Technical) (un enlace al commit cuando el asistente declara su repositorio), y bajo el id del trace en la lista de traces. En **Conversations**, el filtro **Code version** lista los commits que produjeron traces en el intervalo seleccionado, con cuántos traces tiene cada uno, y deja solo las conversaciones y los traces del que elijas. Cuando el asistente declara su repositorio, la ↗ junto a cada versión abre ese commit. Los traces sin commit se siguen listando; simplemente no tienen versión. Para el commit se leen los dos nombres de OTel: `vcs.ref.head.revision` (el actual) y `vcs.repository.ref.revision` (el que envían los SDK de MemTrace). Consulta [Versión del código en cada trace](../library/configuration#code-version-on-every-trace) para que tu asistente lo envíe.
