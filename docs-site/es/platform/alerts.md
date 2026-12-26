# Alertas y presupuestos de coste

MemTrace te avisa cuando algo va mal, en lugar de esperar a que abras el dashboard. Abre **Alerts & budget** en un agente para ver sus alertas, su presupuesto mensual de coste y lo que se ha disparado.

Todo el que puede leer el agente puede ver sus alertas. Crearlas, cambiarlas y borrarlas requiere el permiso `alert:manage`, que tiene el perfil `technical`.

## La pantalla Alerts {#the-alerts-screen}

- Las alertas forman una sola tabla, agrupada en **Firing**, **Healthy** y **Paused**. Cada fila muestra la regla en una frase, el valor actual, el límite y desde cuándo. Encima ves cuántas están disparadas y cuántas sanas, y el presupuesto mensual de coste.
- El interruptor de una fila pausa o reanuda la alerta. **Edit** y **Delete** están en su menú **⋯**; borrar pide confirmación. El presupuesto tiene su propio menú **⋯**.
- La pestaña **History** está agrupada por día y también registra cuándo una alerta vuelve a la normalidad.

## Qué puedes vigilar {#what-you-can-watch}

| Alerta sobre | El valor es | Escribes el umbral en |
|---|---|---|
| **Error rate** | Proporción de conversaciones cuyo último paso falló | % |
| **Latency (p95)** | El tiempo por debajo del cual queda el 95 % de las respuestas | milisegundos |
| **User satisfaction** | 👍 entre los votos 👍 y 👎 de los usuarios finales | % |
| **Custom chart** | El número de un gráfico que guardaste desde un [informe](/es/platform/dashboard#reports) | lo que mida el gráfico |

Cada alerta dice *cuándo el valor sube por encima o baja por debajo de un umbral durante los últimos 5 minutos a 24 horas*. Una alerta de gráfico personalizado necesita un gráfico sobre **un solo paso** y **no desglosado por un detalle**, porque una alerta es un único número.

Cuando creas una alerta, primero eliges **qué vigilar**: *Traffic* (todo lo anterior), *Usage*, *Security* o *Evaluation*. Las tarjetas de la lista llevan una etiqueta con el tipo.

## Alertas de uso {#usage-alerts}

Detectan picos: una clave de API filtrada, un abuso de tu agente o un agente atrapado en un bucle.

| Alerta sobre | El valor, durante la ventana |
|---|---|
| **Cost** | Gasto estimado en USD |
| **Tokens** | Tokens de entrada y salida de las llamadas al modelo |
| **Model calls** | Llamadas que hace el agente a un modelo |
| **Requests** | Peticiones que recibe el agente |
| **Calls in a single request** | La petición con más llamadas al modelo |

Cada una se compara con:

- **Un límite fijo**, por ejemplo «más de 25 llamadas en una sola petición en 15 minutos».
- **Lo habitual de este agente**, por ejemplo «3 veces lo habitual en 1 hora, y al menos 10.000 tokens». Lo habitual es la media de una ventana de esa duración en los 7 días anteriores (para las llamadas en una sola petición, la media de llamadas por petición). El mínimo evita que un agente con poca actividad dé la alarma por nada.

Frente a lo habitual, la alerta muestra **Not enough data** hasta que el agente tiene 24 horas de historial. El valor mostrado es cuántas veces lo habitual es; mientras lo habitual sea muy bajo, se mide contra tu mínimo dividido entre el número de veces.

::: warning Solo avisan
Las alertas de uso nunca detienen ni ralentizan el agente. Solo cuentan lo que llega a MemTrace: una clave robada que se use fuera de tu agente no aparece. Las ejecuciones de evaluación también cuentan como uso.
:::

## Alertas de seguridad {#security-alerts}

Cuentan lo que informan los [detectores de seguridad](/es/library/security) del agente, en una ventana de tiempo como las alertas de tráfico.

| Alerta sobre | El valor es |
|---|---|
| **Detections reported by the agent** | Cuántas detecciones en la ventana, opcionalmente solo de un detector (por ejemplo `secret_leak`) y de una severidad |
| **Blocked tool calls** | Cuántas llamadas detuvo la [política de herramientas](/es/library/security) antes de que se ejecutaran |

Escribes el umbral como un número de eventos («más de 0 `secret_leak` en 15 minutos» te avisa de un solo secreto filtrado). Las detecciones hechas durante una ejecución de red team nunca se cuentan.

::: warning Solo lo que informa el agente
MemTrace cuenta las detecciones que tu agente envía con `memtrace.security`. Si los detectores no están activados, una alerta de seguridad se queda en verde sin significar nada.
:::

## Alertas de evaluación {#evaluation-alerts}

Las evaluaciones offline (incluido el red team) las lanza tu equipo o tu CI: MemTrace no las programa. Por eso estas alertas se comprueban cuando **termina una ejecución nueva**, en menos de cinco minutos, y no sobre una ventana de tiempo. Eliges un dataset por su nombre, o un prefijo de run terminado en `/`, como `redteam/`, para cubrir todas las ejecuciones de red team.

| Alerta sobre | El valor es |
|---|---|
| **Score of the latest evaluation** | La tasa de aprobados de la última ejecución terminada, en %. O bien *por debajo de un valor*, o bien *cae más de N puntos* respecto a la ejecución anterior del mismo dataset y versión |
| **Days without an evaluation** | Días desde la última ejecución terminada, para que te des cuenta de que nadie ha medido el agente desde hace tiempo |

La puntuación puede ser una puntuación concreta por nombre, o **cualquier comprobación** (vacío): un elemento aprueba cuando ninguna de sus puntuaciones verdadero/falso falla, es decir, el 100 % menos la tasa de éxito de los ataques de una ejecución de red team. Los elementos que no se pudieron ejecutar no cuentan, y defines un número mínimo de elementos evaluados (20 por defecto).

Una alerta de evaluación solo se resuelve cuando una **ejecución posterior** vuelve a estar dentro del límite; el tiempo por sí solo nunca la resuelve.

**Ejecuciones repetidas.** Un run lanzado con `repeats` cuenta como una sola evaluación: su puntuación es la media de todas sus repeticiones, y solo se comprueba cuando todas han terminado. Una caída que esté dentro de la variación entre repeticiones (el mismo margen que en **Compare runs**) no dispara la alerta. Sin `repeats` no hay variación que medir y cualquier caída por encima de tu umbral la dispara, así que úsalo cuando tu juez no sea determinista (consulta [Evaluación offline](/es/library/evaluation)).

## Cómo funciona {#how-it-works}

MemTrace comprueba cada alerta cada **5 minutos**. Una alerta está en uno de estos estados:

| Estado | Significado |
|---|---|
| **OK** | La última comprobación estaba dentro del umbral |
| **Firing** | El valor cruzó el umbral. Recibes un email una sola vez |
| **Not enough data** | La ventana tenía menos conversaciones o votos que el mínimo que definiste (o una evaluación tenía muy pocos elementos, o no hay ninguna ejecución con la que comparar), así que el valor no es fiable |
| **Paused** | Has desactivado la alerta |
| **Chart deleted** | Una alerta de gráfico personalizado cuyo gráfico ya no existe. Deja de dispararse en lugar de desaparecer |

Dos reglas mantienen las alertas tranquilas:

- **Con muy pocos datos nunca se dispara.** Para la tasa de error, la latencia y la satisfacción defines un mínimo (20 por defecto): dos conversaciones fallidas a las 3 de la madrugada no son una tasa de error del 100 %.
- **La falta de datos nunca resuelve una alerta.** Si una alerta está disparada y el tráfico se detiene, sigue disparada hasta que una medición real vuelva a estar dentro del umbral.

Recibes un email cuando una alerta **se dispara** y cuando **vuelve a la normalidad**. También puedes pedir un **recordatorio** (desde cada 15 minutos hasta cada día) mientras siga disparada.

Cambiar una alerta la reinicia desde cero: lo que se midió antes ya no significa lo mismo.

## Quién recibe el email {#who-gets-the-email}

Cada alerta tiene su propia lista de direcciones, hasta **10**. No necesitan una cuenta de MemTrace, lo que facilita usar un buzón de guardia. Como eso permite que MemTrace envíe correo a cualquier dirección, está limitado:

- solo las personas con `alert:manage` pueden definir direcciones;
- cada persona recibe su propio email, así que nadie ve las otras direcciones;
- el email lleva el nombre de la alerta, el nombre del agente, la regla, el valor y un enlace. Nunca incluye contenido de conversaciones;
- una organización envía como mucho **100 emails de alerta al día**. A partir de ahí las alertas se siguen registrando y mostrando en la aplicación (y el historial dice "Not emailed"), pero no se envían por correo.

## La campana {#the-bell}

La campana de la parte superior derecha del dashboard abarca todos los agentes que puedes leer. Su número es el de las alertas disparadas ahora más las notificaciones que aún no has leído; se pone roja mientras haya una alerta disparada sin leer.

El panel **Notifications** tiene tres pestañas:

- **All** muestra lo que está disparado ahora y, debajo, lo que ha pasado recientemente.
- **Firing** muestra solo las alertas que superan su límite: el valor actual, tu límite, el agente y desde hace cuánto ("Latency (p95) is 2,807 ms. Your limit is 5 ms.").
- **Budget** muestra los avisos de presupuesto (advertencia, superado, previsión), con lo que has gastado de tu presupuesto mensual. La cantidad es una estimación a partir del catálogo de precios.

Reciente significa los últimos 14 días, hasta 30 notificaciones: alertas que se dispararon o volvieron a la normalidad, y avisos de presupuesto. Los recordatorios no se repiten aquí. Un punto marca lo que no has leído, y **Mark all as read**, en la parte superior de la campana en todas las pestañas, lo limpia, incluidas las alertas disparadas ahora. Una alerta que sigue disparada permanece en la lista, solo marcada como leída, y vuelve a mostrar un punto si se dispara de nuevo. La marca es tuya: no cambia lo que ven los demás.

**View alert**, **See costs** y **Manage alerts** te llevan a la pantalla Alerts de ese agente. Al final, el panel indica cuántas direcciones reciben además la alerta por email. Los avisos de presupuesto enviados antes de que se registrara la cantidad dicen que el presupuesto se está llenando, sin la cifra.

## Presupuesto mensual de coste {#monthly-cost-budget}

El presupuesto tiene su propia vista en **Overview › Summary**: [Spend this month](/es/platform/dashboard#summary) dibuja el gasto hasta ahora y la previsión hasta final de mes.

Un agente puede tener un presupuesto mensual en USD. Eliges el porcentaje de advertencia (80 % por defecto) y quién recibe el email. Recibes **un email por mes y nivel**:

| Nivel | Cuándo |
|---|---|
| **Warning** | El gasto alcanza el porcentaje de advertencia |
| **Exceeded** | El gasto alcanza el 100 % |
| **Forecast** | Al ritmo del mes hasta ahora, el gasto superaría el presupuesto (a partir del tercer día del mes) y todavía no se ha alcanzado la advertencia |

Si el gasto salta del 70 % al 120 % en un solo paso, recibes "exceeded", no una advertencia tardía.

El coste es una **estimación** a partir del [catálogo de precios](/es/platform/dashboard): un modelo sin precio cuenta como cero. MemTrace conserva el coste de cada día, así que la cifra del mes sigue siendo correcta aunque tus traces se guarden menos días de los que han transcurrido del mes.

## Cada cambio queda registrado {#every-change-is-recorded}

Crear, cambiar y borrar una alerta o un presupuesto aparece en el [registro de auditoría](/es/platform/data-protection#the-audit-log) de la organización. El registro guarda cuántas direcciones tiene una alerta, no las direcciones.

## Para quien opera MemTrace {#for-the-person-who-runs-memtrace}

- El evaluador es el CronJob `alerts-evaluate` (cada 5 minutos, con la misma imagen que la API). Para ejecutarlo ahora: `kubectl -n memtrace create job --from=cronjob/alerts-evaluate alerts-now`.
- Los emails necesitan `RESEND_API_KEY` y `EMAIL_FROM`. Sin ellos, las alertas se siguen evaluando y mostrando en la aplicación, y el historial registra que no salió ningún email.
- Los enlaces de los emails usan `APP_URL` en el CronJob, que debe ser la dirección pública del dashboard.
- El historial de alertas se conserva 90 días.

## Qué no está incluido {#what-is-not-included}

Los webhooks (Slack, Teams, PagerDuty) aún no están disponibles; el email y la aplicación sí. Una alerta puede llevar un retraso de hasta cinco minutos más su ventana.
