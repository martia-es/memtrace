# Datasets y evaluaciones offline

La plataforma guarda los datasets contra los que evalúas, los runs que suben tus experimentos y las vistas que los comparan. La parte del SDK (escribir evaluadores, ejecutar `run_experiment`) está en [Evaluación offline](/es/library/evaluation).

## Datasets {#datasets}

**Datasets** muestra cada dataset como una tarjeta de archivo: nombre, versión, número de elementos y de runs, y cuándo se editó por última vez, los más recientes primero. Cambia a **List** para ver una tabla; el dashboard recuerda tu elección. Pasa el ratón por una tarjeta para renombrarlo, duplicarlo, moverlo a una carpeta, fijar su categoría o borrarlo.

Agrupa los datasets en **carpetas**: la franja bajo la barra de herramientas las enumera con cuántos datasets tiene cada una, y al elegir una la página se limita a ella (**No folder** muestra los sueltos). Crea una carpeta con **New folder**; con una elegida puedes renombrarla o borrarla. Borrar una carpeta nunca borra sus datasets: vuelven a **No folder**. Mueve un dataset con el botón de carpeta de su tarjeta. Las carpetas tienen un solo nivel y son visibles para todos los que pueden ver el experimento.

**Duplicate** crea una copia llamada `<name> (copy)` (o `(copy 2)`…) en la misma carpeta y categoría, con los elementos de la última versión; los runs y las versiones anteriores no se copian. El nombre de un dataset no puede repetirse dentro de un experimento al renombrarlo (la API responde `409`).

Da a cada dataset una **categoría** (Functional, Security, Regression u Other) para distinguirlos de un vistazo: se muestra como una etiqueta en la tarjeta y en la lista, la eliges al crear el dataset o más tarde con el botón de etiqueta, y el filtro junto al selector de vista limita la página a una categoría. Un dataset sin categoría no muestra etiqueta.

Para crear un dataset, usa **+ New dataset**, o suelta un archivo `.csv`, `.jsonl` o `.xlsx` en la página (o haz clic en la tarjeta discontinua para elegir uno). Una ventana muestra una vista previa antes de guardar nada:

- **Columnas.** Con una fila de cabecera, se usan las columnas llamadas `input`, `expected_output` y (opcionalmente) `metadata`; sin ella, la primera columna es el input y la segunda el expected output. Puedes elegir otras columnas desde la ventana, y la hoja cuando un archivo Excel tiene varias. En un archivo `.jsonl` cada línea es un objeto con `input`, `expected_output` y, si quieres, `metadata`.
- **Dónde va.** A un dataset nuevo (con el nombre del archivo) o a uno existente: para añadir a un dataset existente, elígelo en la ventana, o usa **Import items** dentro del dataset. Añadir crea una versión nueva.
- **Duplicados.** Las filas cuyo input es idéntico a uno que ya tienes (sin distinguir mayúsculas ni espacios de más), o casi igual (una similitud de texto simple, sin IA), se marcan y se omiten salvo que elijas conservarlas. Las repeticiones dentro del propio archivo también se marcan.
- **Límites.** Hasta 5 MB y 5.000 filas por importación; las filas sin input se omiten.

Abre un dataset para editar sus elementos en la pestaña **Items**. Funciona como una hoja de cálculo: las columnas tienen letras (A Input, B Expected output, C Last edit) y las filas tienen números, la celda seleccionada se muestra en el cuadro de nombre (por ejemplo `B3`) y su texto completo en la barra de fórmulas sobre la rejilla, y la barra de estado de abajo cuenta los elementos y los cambios desde la versión actual. Enter baja, Shift+Enter añade un salto de línea y puedes pegar filas copiadas de Excel o Sheets. La última fila vacía añade un elemento.

Cuando un elemento contiene una conversación (una lista de mensajes, como cuando promocionas un trace), la celda muestra un chip `chat · N` y el último mensaje del usuario (el input) o el último mensaje del asistente (el expected output) como texto plano en lugar de JSON en bruto. Haz clic, o pulsa **Edit in details** en la barra de fórmulas, para leer todos los mensajes por rol. El dataset sigue guardando los mensajes exactamente como se capturaron; para cambiarlos, abre la pestaña **JSON as saved** en los detalles del elemento. Los formatos que el dashboard no reconoce se siguen mostrando como JSON editable.

No se guarda nada hasta que pulsas **Publish**. Todo lo cambiado en esa sesión se convierte en **una** sola versión nueva, con un resumen automático como "Added 3 · Edited 2 · Removed 1". No hay ningún paso manual de "crear versión".

Versionado:

- Añadir o quitar elementos sube el número **mayor**. Editar el contenido solo sube el número **menor**.
- Cada elemento registra quién lo añadió o lo cambió por última vez, y cuándo.
- La pestaña **Versions** es un historial de solo lectura: una fila por versión, con cuántos elementos se añadieron (`+`), modificaron (`~`) o eliminaron (`−`) respecto a la anterior.
- Haz clic en ⓘ en una fila para ver quién cambió qué, con un diff en paralelo. Usa **Compare with** para comparar con cualquier versión anterior.

Los runs del SDK leen la última versión salvo que fijen una con `dataset_version`. Consulta [Versiones de dataset](/es/library/evaluation#dataset-versions).

## De dónde viene cada elemento {#where-each-item-comes-from}

Cada elemento tiene un **Origin**: **Real** (promocionado desde un trace), **Manual** (escrito o importado por una persona) o **Synthetic** (generado por IA). Pasa el ratón por encima para ver el trace, la persona o el modelo, y quién lo editó después. Editar un elemento conserva su origen.

## Generar ejemplos similares con IA {#generate-similar-examples-with-ai}

1. Un administrador de la organización configura el modelo una vez en **Settings › AI model**: la URL de cualquier API compatible con OpenAI (por ejemplo `https://api.groq.com/openai/v1`), un modelo y una clave.
2. En el dataset, selecciona hasta 20 elementos y pulsa **Generate similar**.
3. Elige cuántos (hasta 50) y, opcionalmente, una instrucción.
4. Revisa las propuestas, edítalas o descártalas, y añade el resto como una versión nueva.

Los elementos seleccionados se envían a ese proveedor: comprueba que no contengan nada que no debas compartir. La clave se guarda cifrada y necesita `MEMTRACE_SECRETS_KEY` en la API (consulta [Operaciones](operations.md)).

## Runs {#runs}

Cada run subido por el SDK aparece en **Evaluations → Runs** y en la pestaña Runs de su dataset en **Datasets**. Un run tiene un estado:

- `running`: los elementos todavía están llegando. Los runs en este estado quedan fuera de las vistas de evaluaciones offline, así que una subida parcial nunca parece una regresión.
- `completed`: se han recibido todos los elementos.

Cada run registra la versión exacta del dataset que leyó.

Cada run tiene además un **tipo**, que se muestra como insignia en la lista: **Quality** (el predeterminado) o **Red team** (runs hechos con el módulo `redteam` de la librería). El filtro **Type**, junto a **Dataset**, muestra solo uno de ellos. Filtrado por *Red team*, Runs muestra también la **tasa de éxito de los ataques** de cada run (consulta [Seguridad de agentes](/es/platform/agent-security)).

## Evaluaciones offline {#offline-evals}

**Evaluations → Trends** tiene tres vistas sobre los runs completados. Para abrir **Compare runs** con dos runs ya elegidos, márcalos en **Evaluations → Runs** y elige **Compare runs**.

- **Overview**: un veredicto de salud arriba (Healthy cuando todos los evaluadores de aprobado/suspenso cumplen su objetivo, Needs attention por debajo del objetivo o cuando alguno empeora, Failing por debajo del 50 %), después una lista **Needs attention** con lo que merece la pena mirar en el último run (evaluadores por debajo del 50 % o de su objetivo, evaluadores que bajaron respecto al run anterior y jueces que cambiaron), cada uno con una acción directa para inspeccionar el run o compararlo con el anterior, y luego una tarjeta por evaluador con su último valor, una barra frente a su objetivo (80 % por defecto; consulta [Objetivos de los evaluadores](#evaluator-targets)), elementos aprobados sobre elementos puntuados, variación respecto al run anterior, un sparkline y un estado (Improving, Regressing, Stable, Judge changed o Baseline). Debajo hay un gráfico de aprobados frente a suspensos del último run, los gráficos de tasa de aprobados y de media a lo largo de los runs (aparecen a partir del segundo run) y la lista de runs. Filtra por dataset y rango de tiempo. Haz clic en un punto del gráfico o en un run para abrirlo.
- **Run detail**: un run, con sus métricas, la latencia (p50 / p95 / máx.) y los elementos que dieron error o suspendieron un evaluador booleano.
- **Compare runs**: elige una línea base (A) y un candidato (B). Obtienes las diferencias por evaluador y qué elementos empeoraron o mejoraron. Los elementos se emparejan por input idéntico. También muestra **qué cambió en el dataset** entre sus versiones: elementos añadidos, modificados y eliminados, y qué regresiones tocan un elemento cambiado. Si ambos runs usaron la misma versión del dataset, lo dice, porque la diferencia no viene de los datos.

Haz clic en cualquier elemento de la tabla de un run para abrir un panel a la derecha con su input, la salida esperada y la generada, el error y todas las puntuaciones con la explicación del evaluador (primero las suspendidas), además de la latencia y los tokens cuando tiene un trace. Usa las flechas para moverte entre elementos y **Open trace** para saltar a su trace. Los evaluadores explican un fallo mediante el `comment` de su `Score`, así que escribe uno significativo (por ejemplo, qué regla falló).

La latencia, los tokens y el coste vienen del trace de cada elemento, no del run en sí. Una cifra no aparece cuando el elemento no tiene trace o cuando el trace ha caducado.

### Objetivos de los evaluadores {#evaluator-targets}

Cada evaluador de aprobado/suspenso se juzga contra una **tasa de aprobados objetivo**, 80 % por defecto. Es una propiedad del evaluador, no de un [score config](/es/platform/annotations#score-configs) (esos son rúbricas para etiquetas humanas).

Para cambiarla, abre **Evaluations → Quality trends** y haz clic en **Target … · Edit** en la tarjeta del evaluador (solo perfiles técnicos). Introduce un porcentaje, o elige **Use default** para volver al 80 %. La barra, los gráficos, la lista **Needs attention**, la [puerta de despliegue](/es/platform/assistants) y la [puerta de prompts](/es/platform/prompts) usan todos ese objetivo. Los evaluadores se emparejan por nombre, por experimento.

### ¿Es real la diferencia? Ruido y runs repetidos {#is-the-difference-real-noise-and-repeated-runs}

Un +5 entre dos runs no es necesariamente una mejora. Un agente y un juez LLM no son deterministas, así que ejecutar el **mismo** código dos veces puede dar un 70 % y luego un 75 %. Compare runs te dice qué parte de una diferencia podría ser casualidad, **si** la has medido.

La mides desde tu código, ejecutando el experimento más de una vez en la misma llamada (`repeats=3`, consulta [Medir el ruido de una evaluación](/es/library/evaluation#measure-the-noise-of-an-evaluation)). Las ejecuciones se hacen en condiciones idénticas, así que cualquier diferencia entre ellas es ruido.

Un run con repeticiones aparece como **una sola fila** en **Evaluations → Runs**, marcado con `× 3`, mostrando la media de sus ejecuciones. En **Compare runs**, cada evaluador recibe un veredicto junto a su diferencia:

| Veredicto | Qué significa |
|---|---|
| **Above noise** | La diferencia es mayor que el doble del error estándar del ruido medido (alrededor de un 95 % de seguridad de que no es suerte). Se colorea en verde o rojo según la dirección. |
| **Within noise** | La diferencia es menor. Repetir el run podría dar el signo contrario, así que no se colorea. |
| **Not measured** | No hay ruido con el que comparar. La diferencia se muestra como antes, con una pista. |

El pequeño gráfico junto al veredicto muestra lo mismo: la banda gris es el ruido y el punto es la diferencia. Un punto fuera de la banda es un cambio real.

El ruido viene del run que se haya repetido (o de ambos, combinados). Solo se usa cuando ambos runs comparten el **dataset y su versión** y el **mismo juez** para ese evaluador; si no, el veredicto es **Not measured**, porque el ruido de una configuración no dice nada sobre otra.

Abre un run y elige la pestaña **Variability** para ver sus ejecuciones en paralelo: el resultado de cada evaluador en cada ejecución, la media, el ruido (±) y los **elementos inestables**, que son los elementos cuyo resultado no es el mismo en todas las ejecuciones. Corrígelos o quítalos primero: son los que hacen que la evaluación no sea fiable. Un run con una sola ejecución muestra en su lugar cómo medir su ruido. Con menos de tres ejecuciones el ruido es una estimación aproximada, y la página lo dice.

### Cambios de juez {#judge-changes}

Cada puntuación de un juez guarda el modelo del juez y la huella de su prompt (consulta [Qué juez produjo una puntuación](/es/library/evaluation#which-judge-produced-a-score)). Cuando el juez de un evaluador difiere del del run anterior:

- Los puntos afectados en el gráfico Trend pasan a ser rombos rojos, para marcar que los puntos no son directamente comparables.
- Una alerta enumera el cambio.
- La tarjeta del evaluador muestra "Judge changed" en lugar de una mejora o una regresión, porque esa diferencia mide al juez, no a tu agente.

Las puntuaciones subidas antes de que se registrara la identidad del juez no tienen información del juez.

### Acuerdo con las etiquetas humanas {#agreement-with-human-labels}

Un juez LLM que dice "92 % aprobado" solo es útil si las personas estuvieran de acuerdo con él. Abre un run y la tarjeta **Agreement with human labels** compara cada evaluador de tipo juez con las etiquetas humanas de los mismos elementos.

1. **Llama a tu rúbrica humana como a tu evaluador.** Crea un [score config](/es/platform/annotations#score-configs) con el mismo nombre y tipo que el evaluador (por ejemplo `correctness`, booleano). Los nombres deben coincidir exactamente. La tarjeta enumera los nombres que solo existen en un lado, para que veas por qué falta algo.
2. **Envía una muestra aleatoria a una cola de revisión.** **Send items to a review queue**, en la página del run, pide una muestra aleatoria de N elementos (50 por defecto). También puedes enviarlos todos si el run tiene 500 o menos. La muestra se extrae en el servidor, y su semilla se muestra en la confirmación para que se pueda reproducir. Consulta [Colas de revisión](/es/platform/annotations#review-queues).
3. **Lee la tarjeta.** Para cada evaluador:
   - **Kappa de Cohen** para puntuaciones de sí/no y categóricas: acuerdo más allá del que daría el azar. Alrededor de 0,6 o más es sólido; por debajo de 0,4 significa que el juez no está siguiendo la opinión humana. Se muestra junto al **acuerdo exacto** simple, porque el número simple engaña con datos sesgados. Si el 95 % de los elementos aprueban, un juez que siempre diga "pass" coincide el 95 % de las veces y tiene una kappa de 0.
   - Una **matriz de confusión** (filas: humano, columnas: juez).
   - Para puntuaciones numéricas: error absoluto medio, ρ de Spearman, r de Pearson y la proporción dentro de ±1.
   - **Where they differ**: los elementos en los que juez y humano no coinciden, cada uno enlazado a su fila. Esta es la parte más útil: lee esos elementos y corrige el prompt del juez.

Ten en cuenta:

- **Tamaño de la muestra.** Con menos de 20 elementos comparados la tarjeta sigue mostrando números, pero avisa de que son ruido.
- **Muestreo.** Si los revisores solo etiquetan los elementos que el juez suspendió, el acuerdo no dice nada del resto. Por eso una muestra aleatoria es la opción por defecto. La tarjeta de una cola indica cómo se eligieron sus elementos y avisa cuando la muestra no es puramente aleatoria.
- **Varios revisores en un elemento.** Para sí/no y categorías se usa la etiqueta mayoritaria, y los elementos con empate se dejan fuera y se cuentan. Para números se usa la media.
- **Kappa "–"** significa que no está definida: juez y humanos dieron una única etiqueta a todos los elementos.
- **Jueces mezclados.** Si las puntuaciones de un evaluador en un run vienen de versiones distintas del juez, no se muestra ningún número para él, ya que promediaría dos instrumentos diferentes.

La API de estas vistas está en la [Query API](/es/platform/api#agreement-adr-040).

## Retención {#retention}

- Los traces se conservan 30 días por defecto; un `org_admin` puede [cambiarlo](/es/platform/data-protection#how-long-traces-are-kept). La latencia, los tokens y el coste de un elemento desaparecen con su trace.
- El **texto** de cada elemento de un run (input, output, expected output, error) se descarta después de 180 días. Los runs más antiguos conservan sus puntuaciones, tendencias y resúmenes, pero sus elementos aparecen sin texto.
