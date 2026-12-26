# Informes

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

## Gráficos en un informe {#charts-in-a-report}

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

En la lista, escribe el nombre que quieras para cada paso y cada detalle (los ocultos quedan fuera hasta que marques **Show hidden details**). El campo muestra el nombre automático hasta que escribas el tuyo; vacíalo, o pulsa **Reset**, para volver atrás. Un nombre nuevo se aplica en todas partes a la vez: el constructor, sus preguntas, la frase bajo el gráfico, los gráficos guardados y los informes, incluidos los gráficos que guardaste antes de renombrar, porque recuerdan la clave técnica y no el nombre. Dos pasos (o dos detalles) no pueden compartir nombre. Los nombres pertenecen al experiment, así que los ve todo el que lo abre. Necesitas el permiso `catalog:manage`, que tienen los roles `technical` y `business`.

### Medir un número {#measuring-a-number}

Si tu agente registra un número en un paso —el total de un pedido, una valoración, los artículos de una cesta, los tokens de una llamada al modelo—, puedes sumarlo o hacer su media sin escribir una consulta. Elige un solo paso; cuando tiene números, **Measured as…** ofrece además **Total of a number**, **Average of a number**, **Lowest value of a number** y **Highest value of a number**. Elige uno y después **Of which number?** (se propone el primero). El gráfico dice "Total of order total in tool calls", puedes seguir dividiendo por un detalle o añadiendo condiciones **Only when…**, y los números aparecen tal como son, con hasta dos decimales y sin unidad.

- Solo se ofrecen los **números** de los pasos. Un identificador que resulte ser numérico (`customer_id`) no: sumar ids no significa nada. Los recuentos de tokens se ofrecen aunque sean detalles técnicos, igual que una valoración de 1 a 5.
- Solo participan los spans que llevan un número real: un valor vacío, un texto o un span sin ese detalle se ignora. "How many times" sigue contando todos los spans.
- Un número pertenece a un solo paso, así que al elegir un segundo paso se vuelve a contar.
- Cuando una cifra como un total sube, el gráfico no la marca como buena o mala: solo se juzgan los tiempos y los fallos.
- Un gráfico guardado recuerda el número que mide, y los nombres que diste en el catálogo se le aplican. Los gráficos guardados antes de que existiera esto siguen funcionando sin cambios.
- En el correo del informe, un KPI es una sola cifra para el periodo: los recuentos y totales se suman, el mínimo y el máximo toman el mínimo y el máximo, y las medias, los tiempos y las tasas de fallo se promedian.

### Qué detalles se ofrecen {#which-details-are-offered}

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
