# El ciclo de mejora en 30 minutos

Un recorrido desde una mala respuesta en producción hasta un arreglo probado y desplegado. Usa el agente de referencia del repositorio (`weather_assistant`), pero cada paso funciona igual con el tuyo.

```
trace → failure → dataset → prompt → evaluation → deploy
```

Lo que necesitas antes de empezar:

- La [plataforma en marcha](./getting-started) y un agente enviando traces ([inicio rápido de la librería](/es/library/quickstart)).
- El agente lee su prompt con [`memtrace.prompts`](/es/library/prompts). Sin eso, MemTrace no puede vincular un trace con una versión de prompt, y los pasos 4 y 5 son manuales.
- El rol `technical` en el experimento del agente. Los pasos 1 a 6 lo necesitan; un perfil `business` solo puede etiquetar (consulta [Anotaciones y revisión](./annotations)).

## 1. Encuentra una mala respuesta (3 min) {#_1-find-a-bad-answer-3-min}

Abre **Conversations** y busca un turno que haya salido mal: una insignia de error, un turno muy lento o un 👎 del usuario ([Feedback de usuarios](/es/library/feedback)). Haz clic en él para abrir el trace.

Ves la conversación y, debajo, el árbol de pasos: las llamadas al modelo, las herramientas, los guardrails. El paso en rojo más profundo es la causa; los de encima solo propagaron el error. Fíjate en el **prompt y la versión** que aparecen en el trace (por ejemplo, `weather-system v2`): ese es el texto que produjo la respuesta.

Ejemplo: alguien pregunta *"Will it rain in Sevilla tomorrow?"* y el agente responde con el tiempo de hoy.

## 2. Conviértelo en un caso de prueba (3 min) {#_2-turn-it-into-a-test-case-3-min}

En el trace pulsa **Add to dataset**. Elige un dataset (o crea uno), revisa el **Input**, que se copia del trace, y escribe el **Expected output**: la respuesta que daría un buen agente. Añádelo.

A partir de ahora este caso se ejecuta en cada evaluación. Hazlo con tres a cinco fallos del mismo tipo: un solo caso es una anécdota, un puñado es una prueba de regresión. Si varias personas deben ponerse de acuerdo sobre qué significa «correcto», envía los traces a una [cola de revisión](./annotations#review-queues) y añade los resueltos.

Más sobre este paso: [Datasets y evaluaciones offline](./evaluation#datasets).

## 3. Mide el punto de partida (5 min) {#_3-measure-the-starting-point-5-min}

Antes de cambiar nada, ejecuta el dataset contra el agente tal como está ahora. En el dashboard abre el dataset y pulsa `</>` para generar `run_eval.py` (consulta [Genera el script desde la plataforma](/es/library/evaluation#generate-the-script-from-the-platform)), y luego:

```bash
python run_eval.py
```

El run aparece en **Evaluations → Runs**. Ábrelo: el elemento que añadiste debería fallar. Esta es tu línea base, el run con el que compararás.

## 4. Arregla el prompt (5 min) {#_4-fix-the-prompt-5-min}

Ve a **Prompts**, abre el prompt del trace que falla y pulsa **Fix a failure** (o **Fix with a prompt change** en el propio trace). MemTrace muestra qué falló y abre el editor partiendo de la versión que usó ese trace. Cambia el texto y **Save as draft**.

Después pulsa **Test it on this case**: el agente real se ejecuta con el borrador y con la versión original, lado a lado, sobre el mismo mensaje. Si el borrador es mejor, dale a **Publish**. Un borrador no recibe ninguna etiqueta, así que todavía no cambia nada en ningún entorno.

Más sobre este paso: [Borradores y arreglo de un fallo](./prompts#drafts-and-fixing-a-failure).

## 5. Evalúa el cambio (5 min) {#_5-evaluate-the-change-5-min}

Ejecuta otra vez el mismo dataset, ahora con el agente leyendo la versión nueva (tanto el playground como la evaluación necesitan que el agente lea su prompt mediante `memtrace.prompts`). Luego abre **Evaluations → Runs**, marca la línea base y el run nuevo y pulsa **Compare runs**.

Léelo en este orden:

1. **Diferencia por evaluador.** ¿Subieron los evaluadores que te interesan?
2. **Elementos que empeoraron.** Un arreglo que repara un caso y rompe otros dos no es un arreglo.
3. **Qué cambió en el dataset** entre los dos runs, para saber que la diferencia no son los datos.
4. Con pocos elementos, unos puntos de diferencia pueden ser ruido. Ejecútalo más de una vez antes de fiarte de una mejora pequeña.

Si es peor, vuelve al paso 4 con otro borrador. Nada llegó a producción.

Más sobre este paso: [Evaluaciones offline](./evaluation#offline-evals).

## 6. Promociona el prompt (3 min) {#_6-promote-the-prompt-3-min}

Mueve la etiqueta en este orden: `dev`, `pre` y después `pro`. Con una [política de promoción](./prompts#promotion-policy-evaluate-before-you-promote) en el prompt, MemTrace solo deja que una versión llegue a `pre` o `pro` si una evaluación de esa versión exacta pasó, y una [regla de aprobación](./prompts#approvals-a-second-opinion-before-a-change) puede pedir que otra persona lo confirme.

Como el agente sigue su etiqueta, **un cambio de prompt no necesita despliegue**: mover `pro` cambia lo que dice producción en segundos. Si el arreglo está solo en el prompt, aquí has terminado y puedes saltarte el paso 7.

## 7. Despliega un cambio de código (6 min) {#_7-deploy-a-code-change-6-min}

Si el arreglo tocó código (una herramienta, un guardrail, un ajuste del modelo), necesita un despliegue:

1. Haz push a tu rama. Tu CI ejecuta la evaluación en ese commit y sube el run, etiquetado con el commit ([Configura los despliegues](./deploy-setup)).
2. Abre la tarjeta del agente en **Assistants**. En el entorno pulsa **Deploy**. MemTrace muestra la rama, el commit y si ese commit exacto pasó su evaluación.
3. Si pasó, **Deploy** arranca tu workflow. MemTrace nunca construye ni despliega nada por sí mismo; pide a GitHub Actions que ejecute el tuyo y muestra el resultado.

Un commit sin una evaluación aprobada no se puede desplegar, salvo por alguien con el permiso de gobernanza y un motivo por escrito. La misma comprobación también puede bloquear la pull request: [Bloquea las pull requests que no pasan su evaluación](./deploy-setup#block-pull-requests-that-fail-their-evaluation).

## 8. Cierra el ciclo {#_8-close-the-loop}

Espera a tener tráfico real y compara la versión nueva con la antigua: errores, latencia y coste, en la pestaña **Performance** del prompt. Indica cuánto puedes fiarte de la diferencia. Si salta una [alerta o un presupuesto](./alerts), te enterarás sin tener que mirar.

## Si un paso no funciona {#if-a-step-does-not-work}

| Lo que ves | Causa habitual |
|---|---|
| El trace no muestra ninguna versión de prompt | El agente no lee el prompt con `memtrace.prompts`, o lo compila fuera de un paso trazado |
| **Fix a failure** no lista nada | Solo aparecen los traces de los últimos 30 días que usaron ese prompt |
| **Try it** dice *NOT applied* | El agente necesita `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true` y el middleware de override, en un entorno que no sea de producción |
| El run nuevo no aparece en Compare | El run sigue en `running`, o usó otro dataset |
| El prompt no puede llegar a `pro` | La política de promoción no tiene ningún run aprobado de esa versión exacta |
| **Deploy** está bloqueado | El commit no tiene ninguna evaluación aprobada, o la evaluación se ejecutó con cambios sin confirmar en git |
