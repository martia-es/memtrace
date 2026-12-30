# Protección de datos

Lo que hace MemTrace para que los datos personales no acaben en su almacenamiento. Esta página cubre la parte de la plataforma; la parte del agente está en [Anonimizar datos personales](/es/library/pii).

## Los datos personales nunca llegan a la base de datos {#personal-data-never-reaches-the-database}

Los prompts, las respuestas y los argumentos de las herramientas se guardan como datos de trace cuando la captura de contenido está activada. Los datos personales se detienen por capas, **antes** de que se escriba nada:

| Capa | Dónde | Atrapa | Necesita |
|---|---|---|---|
| **Sin contenido** | Tu agente (`MEMTRACE_CAPTURE_CONTENT=false`; el contenido se captura salvo que lo definas) | Todo: los prompts y las respuestas nunca se envían | Nada. El dashboard no tiene transcripciones |
| **Anonimización en el SDK** | Tu agente, antes de exportar | Todo lo que reconoce Presidio, **incluidos los nombres** | `init_tracer(redact=pii.PresidioRedactor())`, consulta [Anonimizar datos personales](/es/library/pii) |
| **Enmascarado en el Collector** | La plataforma, antes de escribir en ClickHouse | Datos personales con un formato fijo, de **todos** los agentes | Nada: siempre activo |

Cada máscara es el mismo `****` fijo, sea cual sea el tipo o la longitud del dato, así que también oculta lo largo que era el original.

### Qué enmascara el Collector {#what-the-collector-masks}

| Dato | Ejemplos |
|---|---|
| Direcciones de email | `maria.garcia+x@example.co.uk` |
| Números de tarjeta | `4111 1111 1111 1111`, `4111111111111111`, Amex |
| IBAN | `ES91 2100 0418 4502 0005 1332` |
| DNI y NIE españoles | `12345678Z`, `X1234567L` |
| Números de la Seguridad Social de EE. UU. | `123-45-6789` |
| Números de teléfono | `+34 612 345 678`, `612 345 678`, `612-34-56-78` |
| Direcciones IPv4 | `192.168.10.25` |

Revisa todos los atributos de cada span, los eventos asociados a un span (incluidos los mensajes de excepción) y el mensaje de error de un span. Los ids de trace, las marcas de tiempo, las versiones y los recuentos de tokens no se tocan.

### Qué no puede atrapar {#what-it-cannot-catch}

- **Los nombres y el texto libre** (`soy Ana`) no tienen un formato fijo. Solo los encuentra la capa Presidio del SDK, y solo si el agente la activó. Si tus agentes manejan nombres de personas, actívala o no captures contenido.
- Un número de teléfono de 9 dígitos escrito sin espacios ni guiones (`612345678`) parece cualquier otro número y no se enmascara.
- Las direcciones IPv6.

Estos patrones forman parte de la configuración del Collector (`k8s/40-otel-collector.yaml`, procesador `transform/pii`); un operador puede añadir más.

### Compruébalo tú {#check-it-yourself}

`make demo-pii` envía el email de un cliente falso (`cliente.falso@example.com`) en un prompt, en el resultado de una tool y en un error, y después lo busca en ClickHouse, Postgres y Kafka. Necesita el SDK de Python (`pip install -e sdk/python`).
**Pasa** cuando los tres casos están guardados como `****`, hay `0` apariciones del email y termina en `PASA` con código 0. Si no, imprime `FALLA` y sale con error.

En la instalación de Kubernetes: `MEMTRACE_API_KEY=... make demo-pii TARGET=k8s SERVICE=<nombre de servicio del experimento>`.

## Cuánto tiempo se guardan los traces {#how-long-traces-are-kept}

Cuánto tiempo se guardan los traces de un agente depende de su **nivel de riesgo**. Un `org_admin` define un periodo por nivel en **Settings › organización › Risk & retention**, que es el único sitio donde se configura la retención:

| Nivel | Mínimo | Por defecto | Por qué |
|---|---|---|---|
| **High** | 180 días | 180 días | Reglamento europeo de IA, art. 26.6: los registros de un sistema de alto riesgo se conservan al menos seis meses |
| **Unclassified** | 180 días | 180 días | Un agente que nadie ha clasificado todavía podría resultar ser de alto riesgo, y un trace borrado antes no se puede recuperar |
| **Limited** | 1 día | 30 días | Sin mínimo legal: define lo que requiera tu política |
| **Minimal** | 1 día | 30 días | Sin mínimo legal: define lo que requiera tu política |

Puedes definir cualquier número entero de días desde el mínimo hasta **365**; MemTrace rechaza un valor inferior para High y Unclassified, tanto en el dashboard como en la API. El nivel de riesgo de cada agente se declara en la misma página (consulta [Clasificación de riesgo](./assistants#risk-classification)): un agente conserva sus traces durante el periodo de su nivel, así que cambiar su nivel cambia su periodo.

Cada noche (03:30 UTC) MemTrace borra los spans, los episodios de Mem y los hallazgos de Mem más antiguos que el periodo de cada agente. Los cambios y los borrados quedan en el registro de auditoría.

::: warning Reducir un periodo borra datos
La siguiente purga nocturna aplica el nuevo periodo y lo que borra no se puede recuperar. Cuando reduces el periodo de un nivel que tiene agentes, MemTrace muestra cuántos agentes y aproximadamente cuántos spans se ven afectados, y te pide que confirmes. Mover un agente a un nivel inferior puede acortar su periodo del mismo modo, y el diálogo te lo dice. Solo un administrador de la organización puede bajar un nivel.
:::

::: tip Si vienes de una versión anterior
Antes la retención era un valor por defecto de la organización más un periodo propio por experimento. Al actualizar, cada nivel empieza con el periodo antiguo de la organización (High y Unclassified con al menos 180 días) y los periodos propios se descartan: esos agentes ahora siguen su nivel y conservan sus traces más tiempo. Cada periodo descartado se escribe en el registro de auditoría con su valor anterior.
:::

Qué cubre y qué no:

| | |
|---|---|
| **Se borra al caducar** | Los spans (traces, con sus prompts y respuestas si la captura de contenido está activada), los episodios de Mem (objetivo, pasos y resultado estimado de cada conversación) y los hallazgos de Mem (reglas que explican fallos recurrentes) |
| **No se borra** | Las puntuaciones de evaluación, las anotaciones humanas y el feedback de los usuarios finales. No son traces; el feedback debe sobrevivir al trace al que se refiere. El texto de los elementos de las ejecuciones de evaluación tiene su propio límite de 180 días |

::: tip El dashboard mira tan atrás como conserves
Puedes guardar los traces hasta 365 días y el dashboard (listas, métricas, búsqueda) puede mostrar hasta un año: usa los preajustes **90 d** y **1 y** del rango temporal, o elige un rango personalizado. Lo que sea más antiguo que el periodo que definiste ya no existe, así que un rango que llegue más atrás simplemente muestra menos. Los periodos largos son además lo que te permite [exportar](#export-your-data) traces antiguos, por ejemplo para una auditoría. Los rangos amplios leen más datos, así que los gráficos de un año son más lentos que los de un día. Cada span se guarda con el id de su experimento, así que dos organizaciones que usen el mismo `service.name` mantienen su propio periodo. Los spans guardados antes de que existiera ese id solo se borran una vez que se les ha asignado un experimento (consulta el Job `backfill-experiment-id` en [Control de acceso](./access-control.md)).
:::

Operadores: el job es el CronJob `retention-purge`. Para ejecutarlo ahora, `kubectl -n memtrace create job --from=cronjob/retention-purge purge-now`.

## El registro de auditoría {#the-audit-log}

**Admin › organización › Data protection › Audit log** responde a «quién miró qué». Registra:

| Acción | Cuándo |
|---|---|
| Se abrió un trace / una conversación | Una persona abrió el contenido de un trace o una conversación. Abrir el mismo otra vez antes de cinco minutos cuenta una vez |
| Se exportaron datos o el registro de auditoría | Cada exportación, con el rango y el número de registros; cuando termina, su recuento y su SHA-256 |
| Se cambió la retención / Se borraron traces caducados | Una persona cambió un periodo, o el job nocturno borró algo |
| Se añadió un miembro, se creó o se revocó una clave de API | Cambios en quién tiene acceso |
| SSO, SCIM y tokens personales; acceso a despliegues | Ajustes de inicio de sesión, asignaciones de grupos, lo que aprovisiona el proveedor de identidad (actor `scim`), tokens y concesiones. Un token personal aparece en cada organización de su propietario |
| Conexiones, perfil de agente, aprobaciones, despliegues, prompts, destinos de evaluadores | Declarar, aprobar o bloquear una conexión; reglas y decisiones de aprobación; crear y ejecutar despliegues; publicar una versión de prompt y mover o quitar sus etiquetas |
| Borrados | Datasets, elementos y carpetas de datasets, informes, métricas personalizadas, anotaciones, feedback de usuarios, versiones de prompt en borrador |
| Se creó o revocó una relación de partner o una concesión de partner; una persona de una consultora entró en tus datos | Consulta [Control de acceso](/es/platform/access-control). La entrada se registra como mucho una vez por persona y experimento cada cinco minutos, y las lecturas de tu propio personal no se marcan como acceso de partner |
| Se creó, cambió o borró una alerta; se definió o quitó el presupuesto de coste | Cambios en lo que se vigila y en quién recibe el email (el registro guarda cuántas direcciones, no las direcciones) |

Los inicios de sesión, las listas, las métricas, los dashboards y las ediciones que no tienen que ver con la seguridad (datasets, informes, temas) **no** se registran: enterrarían las entradas que importan. El registro guarda identificadores (qué trace, qué persona), nunca el contenido. Las entradas no se pueden editar ni borrar desde MemTrace y se eliminan al cabo de un año. Leer el registro requiere el permiso `audit:read`, que tiene `org_admin`.

### Descargar el registro de auditoría {#download-the-audit-log}

En la misma pantalla, elige un rango de hasta 31 días, pulsa **Prepare download** y después **Download**. Obtienes un fichero JSON Lines, con la entrada más antigua primero. La descarga se registra antes de empezar.

Cada descarga terminada, del registro o de tus datos, deja una entrada **Export completed** con un **Manifest**: el número de registros y el SHA-256 del fichero. Compáralos para saber que el fichero llegó completo y sin cambios (`shasum -a 256 file.jsonl`). Una descarga que se cortó no tiene manifiesto. El manifiesto no es una firma digital.

## Exporta tus datos {#export-your-data}

**Admin › organización › experimento › Export** descarga los datos de un agente como un fichero [JSON Lines](https://jsonlines.org), un registro por línea:

| Tipo | Contenido |
|---|---|
| Traces | Todos los spans, con sus atributos (y prompts y respuestas si la captura de contenido está activada) |
| Anotaciones humanas | Las etiquetas que las personas ponen a los traces |
| Feedback de usuarios finales | Pulgares arriba y abajo de las personas que usan el agente |
| Puntuaciones de evaluación | Resultados de las evaluaciones offline |

Elige el tipo y un rango de hasta 31 días, pulsa **Prepare export** para ver cuántos registros tiene y luego **Download**. Un fichero puede tener como máximo 2.000.000 de registros: elige un rango más corto si hay más. Cada exportación se registra en el registro de auditoría antes de empezar; si no se puede registrar, no se hace.

Exportar requiere el permiso `data:export`, que tiene el perfil `technical`. `org_admin` no: gestiona personas y ajustes pero, por diseño, no lee los datos de los agentes. El mismo endpoint está en la [Query API](/es/platform/api#data-protection-adr-084).
