# Precios y calidad de los modelos

**Model pricing** responde a dos preguntas: cuánto paga tu agente por cada modelo, y si podría pagar menos con una calidad similar. Tiene dos pestañas.

## En uso {#in-use}

La pestaña por defecto. Cubre los modelos a los que llamó tu agente en los últimos 30 días:

- **Spend**, **You could save** y **Without quality score** arriba.
- Una fila por modelo: su parte del gasto, precio por millón de tokens, Arena Elo y la **opción más barata**.

La opción más barata es el modelo más barato, de un proveedor que ya usas, cuyo Elo es **como mucho 15 puntos inferior**. El ahorro aplica su precio a **tus propios tokens de entrada y salida** de esos 30 días. **Compare** muestra los dos modelos lado a lado.

::: warning Es una estimación
Supone que el modelo nuevo usa el mismo número de tokens y resuelve tu tarea igual de bien. Compruébalo con una [evaluación](/es/platform/evaluation) antes de cambiar.
:::

Un modelo sin puntuación o sin precio no recibe ninguna sugerencia. Las copias de un modelo con una fecha o un prefijo de proveedor se suman.

## El precio de su momento {#the-price-of-its-moment}

El coste de una llamada se calcula **cuando llega a MemTrace**, con el precio que tiene el catálogo en ese momento, y se guarda con ella. Si un proveedor cambia sus precios después, lo que ya ejecutaste conserva su coste en conversaciones, traces, overview, evaluaciones, prompts y presupuestos; solo las llamadas nuevas usan el precio nuevo.

- Un modelo que aún no está en el catálogo no muestra coste. Cuando se añade, a esas llamadas se les pone precio **una vez** y después conservan esa cifra.
- Las llamadas registradas antes de que existiera este comportamiento se valoraron con el catálogo del día de la actualización.
- **You could save** compara los modelos a los precios de hoy y aplica esa proporción a lo que gastaste.

## Catálogo completo {#full-catalog}

Todos los modelos cuyo precio conoce MemTrace, junto a cómo los valora la gente en chat.

## Qué significa cada columna {#what-each-column-means}

| Columna | De dónde sale |
|---|---|
| **Input** y **Output** | Precio por millón de tokens, sincronizado cada día desde el catálogo público de [LiteLLM](https://github.com/BerriAI/litellm). MemTrace usa estos precios para calcular el coste de cada llamada que ves en conversaciones y traces. Un nombre de modelo con una fecha o un prefijo de proveedor, como `gpt-5.2-2025-12-11`, usa el precio de `gpt-5.2`; no se da por hecho que variantes como `mini` o `high` cuesten lo mismo. |
| **Quality · Arena Elo** | La puntuación Elo del modelo en la clasificación de texto (global) de [Arena](https://arena.ai), sincronizada cada día. |

Una celda de calidad muestra el **Elo**, su margen (**±4** significa que la puntuación real probablemente esté a menos de 4 puntos), una barra para compararlo con los demás modelos y el **puesto** en la clasificación (**#15** es el decimoquinto).

::: warning Lo que el Elo no te dice
Mide qué respuesta prefiere la gente en un chat. No mide si el modelo resuelve bien **tu** tarea, lo bien que llama a herramientas ni cómo maneja documentos largos. Úsalo para preseleccionar modelos, y usa una [evaluación](/es/platform/evaluation) sobre tu propio dataset para elegir entre ellos.
:::

## Cuando un modelo no tiene puntuación {#when-a-model-has-no-score}

Los nombres se emparejan una vez al día, justo después de sincronizar la clasificación, así que un precio nuevo o una entrada nueva de Arena pueden tardar hasta un día en mostrar una sugerencia. Tus propias decisiones se aplican de inmediato.

Arena y LiteLLM no siempre llaman igual a un modelo. MemTrace muestra una puntuación sin preguntar solo cuando los dos nombres son iguales una vez ignorado el proveedor (`azure/gpt-5.2` y `gpt-5.2` comparten una puntuación). En cualquier otro caso nunca adivina, porque un nombre que difiere en un sufijo puede ser una ejecución distinta del modelo, con una puntuación distinta:

| Nombre en Arena | Elo |
|---|---|
| `claude-sonnet-4-5-20250929` | 1439 |
| `claude-sonnet-4-5-20250929-high-32k` | 1435 |

| Lo que ves en la celda | Qué significa |
|---|---|
| Una puntuación, con **via gpt-5.2** | El modelo es una copia de otro (otro proveedor) y comparte su puntuación. |
| `Arena: claude-sonnet-4-5-20250929` y **Confirm match →** | Arena tiene un modelo con un nombre parecido. Nadie ha dicho todavía que sea el mismo modelo. |
| **Awaiting confirmation** | Lo mismo, pero tú no puedes confirmarlo. Alguien con el perfil `technical` sí puede. |
| **— No Arena equivalent** | Arena no publica ningún modelo con ese nombre. |
| **— Arena doesn't list it** | Alguien de tu equipo lo comprobó y decidió que Arena no publica este modelo. |
| **no longer ranked** | El modelo estaba en la clasificación y se ha retirado. Ves su última puntuación conocida. |

## Confirmar una correspondencia {#confirm-a-match}

Haz clic en **Confirm match →** en una fila, o en **Review matches** en el aviso azul (aparece solo cuando un modelo que usa tu agente está esperando). Se abre un panel con una tarjeta por modelo:

- **Your model** es el nombre en el catálogo de precios.
- En **Arena lists it as…** ves cada candidato con su Elo, puesto y votos. El de nombre más parecido aparece seleccionado y marcado como **CLOSEST NAME**; elige otro si es el correcto.
- **Confirm match** guarda la elección y la puntuación aparece en la tabla.
- **None of these** descarta esos candidatos; no se vuelven a ofrecer.
- **Arena doesn't list it** marca el modelo como no publicado, así que deja de ofrecerse.

Esto solo decide de dónde sale la puntuación de calidad. No cambia cómo se ejecuta tu agente ni cómo se calcula su coste. Una decisión se aplica a **toda la organización**, se mantiene cuando vuelve a ejecutarse la sincronización diaria y queda en el [registro de auditoría](/es/platform/data-protection#the-audit-log). Necesitas el permiso `pricing:manage`, que tiene el perfil `technical`.

El panel empieza con los modelos **en uso**, los que aparecen en los traces de tu agente en los últimos 30 días. **Others** son modelos que tienen un candidato pero a los que tu agente no llama; puede haber cientos, así que el panel muestra 20 cada vez.

## La vista Needs review {#the-needs-review-view}

Bajo el aviso de **Full catalog** puedes alternar entre **All models** y **Needs review** (los modelos que esperan una correspondencia). La elección va en la dirección (`?show=all`, `?show=review`), así que puedes compartir el enlace.

## La campana {#the-bell}

Cuando un modelo que usa tu agente está esperando una correspondencia, la campana muestra una pestaña **Models** con **Review matches →**. Es una tarea pendiente, no un evento: permanece hasta que alguien decide y entonces desaparece. Solo la ven las personas que pueden decidir. No se envía por email, porque una puntuación que falta no cuesta nada mientras espera. Los modelos que tus agentes no usan nunca notifican; solo aparecen en **Needs review**.

## De dónde salen las puntuaciones {#where-the-scores-come-from}

Los datos de calidad son el dataset público `lmarena-ai/leaderboard-dataset` de [Arena](https://arena.ai), publicado bajo la licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La página menciona a Arena y muestra la fecha de la clasificación.

- Un job diario la descarga. Si la descarga falla o el fichero parece incorrecto, las puntuaciones que ya tienes se quedan como estaban; envejecen, pero no desaparecen.
- Antes de la primera sincronización la columna **Quality** está oculta y los precios funcionan como siempre.
- Solo se muestra la clasificación de texto (global). Otros tableros de Arena, como el de código o el de visión, no.

**Operadores:** para ejecutar la sincronización ahora, usa `make quality-sync`. El job es el CronJob `model-quality-sync` y necesita acceso a `huggingface.co`.
