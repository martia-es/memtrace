# Anotaciones y revisión

Etiquetas humanas sobre los traces: rúbricas (score configs) que definen qué se puede puntuar, el panel **Annotate** donde las personas etiquetan un trace, colas de revisión que reparten traces a un equipo y la promoción de un trace revisado a un dataset.

## Todo el flujo en una página {#the-whole-flow-in-one-page}

De un trace lento o fallido a una prueba de regresión, quién hace qué:

| # | Quién | Dónde | Qué ocurre |
|---|---|---|---|
| 1 | Técnico | Conversations / Traces | Detecta traces lentos, que fallan o que parecen incorrectos. |
| 2 | Técnico | **Review → New queue** | Crea una cola: rúbrica (score configs), quién puede anotar y revisiones necesarias por trace. Añade los traces (**Add to queue**, o un filtro en **Add traces**). |
| 3 | Negocio (y técnico, si está en la lista) | **Review** (Assigned to me) | Etiqueta cada trace de forma **independiente** según la rúbrica. Nadie ve las respuestas de los demás. |
| 4 | Técnico | **Review → View results** | Ve la cola como un tablero. Las conversaciones en las que los revisores no coinciden esperan en **You decide**. |
| 5 | Técnico | **You decide** (abre una tarjeta) | Elige el **valor final** y, opcionalmente, escribe lo que el agente debería haber dicho. Las etiquetas de los revisores nunca se cambian. |
| 6 | Técnico | Columna **Ready** | Marca las tarjetas, elige un dataset y el origen del **expected output**, y pulsa **Add to dataset**. |
| 7 | Técnico | SDK / **Evaluations** | Ejecuta `run_experiment` contra el dataset con cada cambio del agente y compara los runs en **Evaluations → Offline evals**. |

Una tarjeta solo se puede marcar cuando tiene todas sus revisiones y ningún desacuerdo abierto. Los perfiles de negocio etiquetan; nunca ven el tablero, las respuestas de otros revisores ni el dataset.

## Score configs {#score-configs}

Un score config fija qué se puede puntuar y cómo. Sin él, dos personas que escriban `tone` pueden referirse a una escala de 1 a 5 y a una elección `formal`/`casual`, y sus etiquetas no se pueden comparar.

Cada config tiene:

- un `name`,
- un tipo que coincide con las puntuaciones que ya produces: `numeric` (con un rango mínimo y máximo), `boolean` o `categorical` (al menos dos etiquetas, cada una con un número opcional para escalas ordinales como `bad=0, ok=1, good=2`),
- una guía opcional para quien anote,

Los perfiles técnicos los gestionan en **Admin → experiment → Score configs**, o con **New score config** en el panel Annotate de un trace. Cualquiera con acceso al experimento puede leerlos.

Las etiquetas humanas duran mucho, así que un config no puede reinterpretar en silencio las etiquetas antiguas:

- El tipo es fijo.
- Un rango numérico solo puede ampliarse.
- Solo se pueden añadir categorías.
- "Borrar" archiva el config. Sigue siendo legible pero no admite anotaciones nuevas.

Para empezar de cero, archívalo y crea uno nuevo. El nombre antiguo queda libre para reutilizarse.

Da a un config el mismo `name` y tipo que a uno de tus evaluadores (por ejemplo `correctness`) para alinear las puntuaciones humanas y las del juez. Si los tipos difieren, se informan como no comparables en lugar de mezclarse.

## Anotar un trace {#annotating-a-trace}

Abre cualquier trace y pulsa **Annotate**; en la vista **Table** de una conversación cada turno tiene su propio botón **Annotate**, así que puedes etiquetar un turno sin salir de la conversación. Cada score config del experimento aparece con su guía y el control adecuado: botones para sí/no y categorías, una escala numérica corta o un campo numérico para rangos amplios. Elige un valor, añade un comentario opcional y pulsa **Save**. Puedes puntuar el trace completo o, con **Selected span**, el span resaltado en el árbol, por ejemplo una llamada a herramienta equivocada.

El panel de la conversación también tiene una sección **Labels, evaluations and review queues** (plegada por defecto, en las vistas Technical y Business): las **Human labels** (valor, quién la puso, span y comentario, o "Not annotated yet"), las **Evaluations** automáticas (puntuaciones de código o de un juez LLM, con su origen; solo se muestran en traces que se evaluaron en un run de dataset) y las **Review queues** que contienen el trace, con el estado de su elemento.

- Tu etiqueta es tuya. Si vuelves a guardar, la editas, y **Retract** la quita.
- Las etiquetas de otras personas se muestran con su autor. Varias personas pueden etiquetar el mismo trace y config.
- Los perfiles técnicos pueden retirar la etiqueta de cualquiera (moderación).
- Las **puntuaciones automáticas** de los runs de evaluación que hacen referencia al trace aparecen debajo de las etiquetas humanas, marcadas con su origen (`code` o `llm_judge`). Los juicios de máquina y humanos aparecen en un único sitio.
- Si el trace pertenece a una cola de revisión, el panel enumera las colas en las que está y el estado de su elemento en cada una ("Weekly QA · completed").
- Las etiquetas se conservan aunque la retención elimine el trace. Archivar un config nunca oculta las etiquetas que ya se hicieron con él.

## Colas de revisión {#review-queues}

Anotar un trace cada vez no escala hasta un proceso de revisión. Una **cola de revisión** es un lote de traces para que tu equipo los trabaje con una rúbrica, de modo que nada se revise dos veces ni se olvide. Abre **Review** en la barra lateral.

1. **Crear una cola** (perfiles técnicos): un nombre, instrucciones opcionales para los revisores, **quién puede anotar**, los score configs que se usarán como rúbrica (cada uno obligatorio u opcional), cuántas revisiones independientes necesita cada trace (de 1 a 10, nunca más que las personas que elijas) y el **orden de revisión**: *Oldest first* (por defecto) o *Most uncertain first*. Con el segundo, los traces cuyo resultado está menos claro llegan antes a los revisores: aquellos cuyo análisis automático es ambiguo (ni claramente bueno ni claramente fallido), o en los que las señales se contradicen (el evaluador lo aprueba pero el usuario puso un 👎, o el evaluador lo suspende y el usuario puso un 👍). Los traces que el análisis todavía no ha procesado van al final. El orden se fija cuando se añade un trace, así que uno añadido antes de que terminara su análisis mantiene la posición de "desconocido". Solo las personas que elijas pueden tomar y etiquetar traces de esa cola, así que puedes reservarla a perfiles de negocio; ser miembro del experimento no basta, y los administradores que no estén en la lista tampoco pueden anotar. Elige personas que ya tengan acceso al experimento: sus miembros y los administradores de la organización (así un org admin puede asignarse a sí mismo). En los **Settings** de la cola puedes cambiar la lista más tarde; quitar a alguien conserva lo que ya etiquetó.
2. **Añadir traces** (perfiles técnicos): **Add traces** añade los traces que cumplen un filtro *en este momento*: ventana de tiempo, estado, spans fallidos, duración mínima, hasta 500. La cola guarda sus ids; no sigue el tráfico nuevo. Marca **Pick them at random** para sacar los traces al azar de entre todas las coincidencias (hasta las 5.000 más recientes) en lugar de tomar las primeras. Desde cualquier trace, **Add to queue** añade ese trace.
3. **Review**: la pantalla está hecha para ir rápido. Muestra la última pregunta de la conversación y la respuesta del agente resaltada como "Reply to review"; los mensajes anteriores están plegados bajo "N earlier messages". Las llamadas a herramientas y sus datos se pliegan en una línea ("Used Get weather (location: Almeria)", o "3 tool calls"); pulsa **Show** para leerlas. Los system prompts están ocultos. Si el trace no tiene respuesta final, la página lo dice. Escribe las anclas de la escala (qué significan un 1 y un 5) en la descripción del score config; se muestran bajo el criterio. Con el teclado: **1–9** eligen una respuesta y pasan al siguiente criterio, **Enter** envía, **S** salta y **N** añade una nota. Un criterio respondido se pliega en una línea con tu respuesta; pulsa **Change** para editarla. **Add note** añade una nota opcional a un criterio. **Submit & next** guarda tus etiquetas y trae el siguiente. Las **Instructions** (las de la cola) están abiertas en el primer trace y plegadas después. **Technical trace ↗**, para perfiles técnicos, abre el trace completo en una pestaña nueva. **Skip** devuelve el trace a los demás; solo volverás a verlo cuando hayas pasado por todos los traces que todavía no has visto. Nadie recibe dos veces un trace que ya ha etiquetado, y con varios revisores por trace cada uno lo etiqueta de forma independiente. Al recargar la página vuelve el trace que tenías abierto.
4. **Seguir el progreso**: cada cola de la tabla muestra un aviso con cuántos elementos quedan por revisar ("3 of 5 pending", o "All caught up" cuando no queda ninguno). Cada fila muestra también las fotos de perfil de las personas que pueden anotar esa cola (sus iniciales si no tienen); pasa el ratón por una para ver el nombre. Las colas con elementos pendientes aparecen primero y marcadas, para que veas dónde centrarte. **Review** solo aparece en las colas en las que eres una de las personas que pueden anotar, y solo esas cuentan en la insignia de pendientes de la barra lateral. Los administradores ven además un aviso, **Ready for you**, cuando los revisores han terminado elementos que todavía no están en ningún dataset; la fila de la cola muestra cuántos, y **Open results** abre la cola. **View results** y **Details** abren la página propia de la cola. Los perfiles técnicos la ven como un [tablero](#the-queue-board), con **Summary** (recuentos de completados y pendientes, lo que ha hecho cada revisor y cuánto coinciden) y **Settings** (revisiones por elemento, quién puede anotar, la rúbrica y todos los elementos) arriba. Quienes solo revisan ven el progreso, las instrucciones, la rúbrica y un botón **Review**.

Cosas que conviene saber:

- Tus etiquetas son anotaciones normales, así que aparecen con tu nombre en el panel Annotate del trace.
- Un trace que empezaste pero nunca enviaste vuelve al conjunto a los 15 minutos, así que una pestaña cerrada nunca bloquea la cola.
- Si un trace ya no existe cuando lo abres (retención), pulsa **Skip**. Un administrador puede marcarlo como **unreviewable** en los Settings de la cola para que deje de repartirse.
- Cambiar "reviews required per item" en una cola en marcha reabre los elementos que ya no tienen suficientes revisiones y completa los que ahora sí.
- Una rúbrica puede crecer cuando la cola ya tiene elementos, pero no se puede quitar de ella un score config.
- Los perfiles técnicos pueden archivar una cola. Las colas archivadas siguen siendo legibles pero ya no reparten elementos.

El **Summary** de la cola muestra también cuánto coinciden entre sí sus revisores (kappa media, o Spearman para números). Ese es el techo de cualquier juez: un acuerdo bajo entre personas suele significar que la rúbrica es ambigua.

Las colas creadas a partir de los elementos de un run muestran además la tarjeta de juez frente a humano. Consulta [Acuerdo con las etiquetas humanas](/es/platform/evaluation#agreement-with-human-labels).

## Promocionar un trace a un dataset {#promoting-a-trace-to-a-dataset}

¿Has encontrado un trace en el que el agente se equivocó? Ábrelo y pulsa **Add to dataset**. Elige un dataset, comprueba el **Input** (copiado del trace), escribe el **Expected output** (la respuesta correcta) y añádelo. A partir de entonces el caso se ejecuta con cada experimento contra ese dataset.

- El elemento es una **copia**. Sigue funcionando aunque la retención borre el trace más adelante. Quita los datos personales del input en el formulario antes de añadirlo, porque el elemento dura mucho.
- Lo que respondió el agente se guarda en los metadatos del elemento (`promotedFrom.observedOutput`), nunca como expected output. Un pulgar abajo dice qué está mal, no qué está bien, así que tú escribes la respuesta correcta. Sin ella, solo pueden puntuar el elemento los evaluadores que no necesitan referencia (como LLM-as-judge).
- Cada adición crea **una nueva versión mayor** del dataset. Añadir dos veces el mismo trace se rechaza (`already_promoted`).
- El trace necesita contenido guardado (se captura por defecto; no si el agente define `MEMTRACE_CAPTURE_CONTENT=false`). Si no, el input está vacío y tienes que escribirlo.
- Editar más tarde los metadatos del elemento nunca elimina `promotedFrom`, así que la vista de diff sigue mostrando de dónde vino cada elemento.

Para promocionar muchos a la vez, usa el tablero de una cola.

## El tablero de la cola {#the-queue-board}

Abre una cola desde **Review → View results**. Cada conversación es una tarjeta con la pregunta del usuario, en la columna de su estado real. Cuando añades un trace, la cola guarda su propia copia de lo que dijeron el usuario y el agente (sin system prompt ni datos de herramientas), así que puedes seguir leyéndolo, revisándolo y añadiéndolo a un dataset después de que la [retención](#conversations-kept-by-a-queue) borre el trace.  Las tarjetas no se arrastran: se mueven solas cuando alguien las revisa, decide o añade a un dataset.

| Columna | Qué contiene | Qué hacer |
|---|---|---|
| **To review** | Todavía faltan revisiones ("1 of 2 reviews"). **Your turn** marca las que puedes revisar y aún no has revisado. | Abre una tarjeta **Your turn** para ir a la pantalla de revisión, que reparte la siguiente conversación de la cola. |
| **You decide** | Los revisores no coinciden. | Abre la tarjeta y resuélvelo. |
| **Ready** | Todas sus revisiones y ningún desacuerdo abierto. | Márcala y añádela a un dataset. |
| **In dataset** | Ya está en un dataset, con su nombre y versión. | Nada. |
| **Reviewed** | Resultados de un run, ya revisados. No se pueden añadir a un dataset desde aquí. Solo se muestra si hay alguno. | Nada. |
| **Unreviewable** | Un revisor lo marcó como imposible de juzgar. Plegada; solo se muestra si hay alguno. | Nada. |

**Only mine** deja las tarjetas que necesitan algo de ti: revisar, decidir o añadir. Sin contenido capturado, una tarjeta muestra el trace id en lugar de la pregunta.

### Paso 5: Resolver un desacuerdo {#step-5-settle-a-disagreement}

### Conversaciones que conserva una cola {#conversations-kept-by-a-queue}

La copia permanece hasta que quites la conversación de la cola (abre la tarjeta, **Remove from queue**; las respuestas ya dadas se conservan). Se guarda más tiempo que la retención de tus traces, así que quita las conversaciones que no debas conservar. Una conversación que se borró antes de que la cola pudiera copiarla se quita de la cola automáticamente la próxima vez que se abra el tablero; las puntuaciones de los revisores se conservan.

Abre una tarjeta para ver la conversación, qué respondió cada revisor y sus comentarios. Puedes definir dos cosas:

| Campo | Qué es | Obligatorio | Para qué se usa |
|---|---|---|---|
| **Final value** | Tu etiqueta final para el criterio, por ejemplo "Concise: No" o "Tone: 3". | Sí, para resolver un desacuerdo | Pasa la tarjeta a **Ready**. Con "The label of…" más abajo se convierte en el expected output. |
| **What should the agent have said?** | La respuesta correcta, con tus palabras. | No | Se convierte en el **expected output** del elemento del dataset, elijas lo que elijas al añadirlo. |

**Save** los guarda; **Clear decision** quita el valor final. Las etiquetas de los revisores nunca se cambian, así que las cifras de acuerdo (kappa, Judge verdict) siguen siendo honestas y queda constancia de quién dijo qué. Las conversaciones en las que todos coinciden no necesitan decisión, pero puedes abrirlas para escribir la respuesta correcta.

### Paso 6: Añadir al dataset {#step-6-add-to-dataset}

Marca una o más tarjetas en **Ready**. Aparece una barra en la parte inferior:

1. **Dataset**: a dónde van los elementos. Créalo antes en **Evaluations → Datasets** si no tienes ninguno.
2. **Expected output**: qué tomará cada elemento nuevo como respuesta correcta. La etiqueta de un revisor es un veredicto ("Yes", "5"), no una frase, así que tú decides de dónde sale la respuesta. **Una respuesta correcta que hayas escrito siempre gana**; la opción solo decide las conversaciones que no tienen una.

| Opción de la lista | Las conversaciones sin respuesta escrita reciben… | Úsala cuando |
|---|---|---|
| **Only the answer I typed** (por defecto) | Ningún expected output. Solo pueden puntuarlas los evaluadores que no necesitan referencia (como LLM-as-judge). | Juzgas por criterios (tono, concisión) y no hay una única respuesta correcta. |
| **The reply that was reviewed** | La respuesta del agente que juzgaron los revisores, copiada tal cual. | Las respuestas revisadas son buenas y las quieres como referencia. Escribe la respuesta correcta en las que no lo sean. |
| **The label of "&lt;criterion&gt;"** (una entrada por criterio categórico) | La etiqueta acordada o final de ese criterio, por ejemplo `Yes`. | El criterio es en sí la respuesta, como una clasificación. No se ofrecen criterios numéricos ni booleanos: una puntuación no es una respuesta de referencia. |

3. **Add to dataset**: crea los elementos. Recibes un aviso con cuántos se añadieron y por qué se omitió alguno.

Qué esperar después:

- Los elementos son **copias**, así que sobreviven a la retención de traces. Cada vez que añades se crea **una nueva versión del dataset** (una por cada 100 elementos), así que marca todos los que quieras y añádelos juntos.
- Las tarjetas pasan a **In dataset**, con el dataset y su versión. El elemento recuerda su cola (`promotedFrom.queueId`) y la respuesta original del agente (`promotedFrom.observedOutput`), aunque la respuesta no se haya usado como expected output.
- Se omiten, con el motivo en el aviso: los traces que ya están en el dataset y los traces sin input guardado (se guarda salvo que el agente defina `MEMTRACE_CAPTURE_CONTENT=false`).

### Paso 7: Usar el dataset {#step-7-use-the-dataset}

Ábrelo en **Evaluations → Datasets** para revisar o editar los elementos. Ejecuta `run_experiment` contra él desde tu código o CI (puedes fijar una versión con `dataset_version="2.1"`); los resultados aparecen en **Evaluations → Offline evals**. Consulta [Evaluación](/es/library/evaluation).

- Una fila cuyo trace ya está en un dataset muestra un enlace ("→ Regression v3.0") a él. Los elementos nuevos recuerdan de qué cola vinieron (`promotedFrom.queueId`).

Una vez etiquetados los elementos de un juez, **Judge verdict** en la pestaña **Summary** dice en lenguaje claro si el juez coincide con tus revisores: fíate de él, revisa su rúbrica o no uses su puntuación.

La API acepta varios traces en una sola llamada, lo que crea una única versión para todos. Consulta la [Query API](/es/platform/api#evaluation-adr-028-adr-031-adr-032).

## Dónde está la API {#where-the-api-is}

Los score configs, las anotaciones y las colas tienen sus propios endpoints. Consulta [Query API](/es/platform/api#score-configs-adr-036), [Anotaciones](/es/platform/api#annotations-adr-037) y [Colas de anotación](/es/platform/api#annotation-queues-adr-039).
