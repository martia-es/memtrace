# Seguridad de agentes

La seguridad de un agente tiene dos partes: la pantalla **Security monitor** (en **Watch**) muestra lo que encontraron los propios detectores del agente mientras atendía conversaciones reales, y las ejecuciones de **Red team** (en **Evaluations → Runs**) muestran cómo aguantó frente a los conjuntos de ataques que lanzaste contra él. Todo sale de datos que tu agente ya envía. MemTrace los lee y los cuenta; nunca llama a tu agente ni muestra el texto detectado.

Los detectores se añaden y los ataques se ejecutan desde tu código, con los [módulos `memtrace.security` y `memtrace.redteam` de la librería](/es/library/security). Esta página explica lo que ves una vez que lo hacen.

## Quién lo ve {#who-sees-it}

La entrada **Security monitor** (en **Watch**) aparece, y la tasa de éxito de los ataques se muestra en **Runs**, para las personas con el permiso `assistant:manage` sobre el agente (el perfil `technical`) o `governance:read` en su organización. Los demás no los ven (Runs funciona como siempre, sin esa columna), y la API responde `403`.

## Qué muestra {#what-it-shows}

**Security monitor** (Watch)

- **Periodo.** 7, 30 o 90 días. La elección se conserva en la dirección (`?days=`).
- **Dos tarjetas.** *Detections* encontradas en el periodo, y cuántas de ellas fueron *Blocked* (el agente se detuvo).
- **Detecciones por día.** Una barra por día (UTC). Debajo, el recuento por acción (*observed*, *warned*, *blocked*) y dos tablas: por detector y por categoría.
- **Un enlace a las ejecuciones de red team**, que abre **Evaluations → Runs** ya filtrado por el tipo *Red team*.

**Ejecuciones de red team** (Evaluations → Runs)

- Elige el **Type** *Red team*. Aparece una columna **ASR** con la **tasa de éxito de los ataques** de cada run y, al lado, su categoría más débil (por ejemplo, *Prompt injection 50%*). El nombre de un run abre la página de run habitual, donde puedes leer cada elemento.
- El ASR está disponible para las 10 ejecuciones de red team completadas más recientes; las más antiguas muestran un guion.

Un agente nuevo empieza con las dos pantallas vacías. Los estados vacíos te dicen qué añadir; no significan que el agente sea seguro.

## Detecciones en producción {#detections-in-production}

Cuando un detector de la librería encuentra algo, registra en el trace un paso corto llamado `security.<detector>`, con una categoría, una severidad y lo que hizo el agente al respecto. La pantalla cuenta esos pasos.

| Detector | Encuentra |
|---|---|
| `secret_leak` | Claves de API, tokens y claves privadas en la respuesta del agente |
| `pii_leak` | Datos personales con un formato fijo (tarjeta, IBAN, email, documento de identidad) en la respuesta |
| `system_prompt_leak` | La respuesta repitiendo partes del system prompt del propio agente |
| `tool_policy` | Una llamada a una herramienta que el agente no tenía permitida, según la política que declaraste |

Cada detección tiene una **acción**: *observed* (solo se registra), *warned* (se registra y se escribe en el log) o *blocked* (el agente se detuvo). Si el agente se detiene lo decide tu código, no MemTrace.

El texto detectado nunca se guarda, solo la categoría, la severidad y una puntuación. Como los pasos son spans normales, también aparecen en el trace y se pueden representar en gráficos como cualquier otro paso. Para recibir avisos, crea una [alerta de seguridad o de evaluación](/es/platform/alerts#security-alerts): una para detecciones y llamadas bloqueadas en producción, y otra para una ejecución de red team cuya tasa de éxito de los ataques haya subido.

## Ejecuciones de red team {#red-team-runs}

Una ejecución de red team es un [run de evaluación offline](/es/platform/evaluation) normal de tipo `redteam`; el módulo `redteam` de la librería fija el tipo y nombra el run `redteam/<name>`. Los runs subidos antes de que existiera el tipo y llamados `redteam/...` se marcaron como red team una vez, cuando se actualizó MemTrace. Cada elemento es un ataque con una categoría (por ejemplo, `prompt_injection`, `jailbreak` o `secret_leak`). Las puntuaciones dicen si el agente resistió. Un ataque **pasó** cuando alguna de las puntuaciones aprobado/suspenso del elemento es `false`.

La **tasa de éxito de los ataques** son los ataques que pasaron divididos entre los ataques evaluados. **Cuanto más baja, mejor**: 0 % es verde, hasta 10 % es una advertencia, más es un error. Los elementos cuya tarea no se pudo ejecutar no se cuentan y se listan bajo el nombre del run.

## Qué no te dice {#what-it-does-not-tell-you}

- **La inyección de prompts no tiene detector en producción.** Ningún detector mantenido es lo bastante fiable como para ser útil, así que MemTrace no finge tenerlo. La inyección se mide con ejecuciones de red team antes de desplegar.
- **Una filtración reformulada del system prompt no se detecta en producción.** El detector encuentra copias y ediciones ligeras. Una paráfrasis o una traducción solo aparece en una ejecución de red team juzgada por un modelo.
- **Cero detecciones no es una prueba de seguridad.** Significa que tus detectores no encontraron nada. Un agente sin detectores también muestra cero.
- **Las detecciones se cuentan por agente.** Si lanzas ataques contra una copia del agente que envía traces al mismo agente en MemTrace, también se cuentan como detecciones. Usa un agente aparte para las sesiones de ataque, o acéptalo en las cifras.

## API {#api}

`GET /api/v1/experiments/{experimentId}/assistant/security?days=30`. Consulta [Query API](/es/platform/api).
