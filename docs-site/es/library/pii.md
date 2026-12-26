# Anonimizar datos personales

MemTrace enmascara los **secretos** (API keys, contraseñas, tokens) por sí solo. Los **datos personales** (nombres, emails, números de teléfono, documentos de identidad, números de tarjeta) no tienen una forma fija, así que solo se anonimizan si lo activas. Esta página explica cómo hacerlo, para que nada personal llegue al almacenamiento de la plataforma.

## Por qué anonimizar en el SDK {#why-anonymize-in-the-sdk}

Con la captura de contenido activada, los prompts, las respuestas y los argumentos de las herramientas se almacenan como datos de las traces. Anonimizar en el SDK, antes de exportar los spans, significa que los datos personales nunca salen de tu proceso en claro, así que no hay que confiar en que nada posterior los limpie.

Tus opciones, de la más estricta a la más flexible:

1. **No capturar contenido** (`MEMTRACE_CAPTURE_CONTENT=false`). Solo se almacenan nombres, tiempos, modelos y recuentos de tokens. No se puede filtrar nada personal, pero el dashboard no tiene transcripciones.
2. **Capturar contenido (el valor predeterminado) y anonimizarlo** con los pasos de abajo.
3. **Capturar el contenido tal cual**, solo si tu política de datos lo permite. Los secretos se siguen enmascarando.

## Una segunda red en la plataforma {#a-second-net-on-the-platform}

El SDK es la capa más fuerte, pero solo funciona si el agente la activa. Como red de seguridad, el Collector de la plataforma también enmascara, **antes de escribir nada en la base de datos**, los datos personales con formato fijo: emails, números de tarjeta, IBAN, DNI/NIE españoles, SSN estadounidenses, números de teléfono y direcciones IPv4. Se aplica a todos los agentes, sea cual sea la configuración de su SDK. Los nombres y el texto libre no tienen un formato fijo, así que solo el SDK puede detectarlos. Consulta [Protección de datos](/es/platform/data-protection).

## Instalación {#install}

::: tip TypeScript
Presidio no tiene motor en JavaScript, así que `pii.PresidioRedactor` consulta a un servicio Presidio analyzer (los mismos reconocedores y modelos que el SDK de Python) y enmascara los hallazgos con `****`. Ejecuta el servicio junto al agente, porque el texto de tus spans se le envía:

```bash
docker run -p 5002:3000 mcr.microsoft.com/presidio-analyzer
```

Si deja de responder, el contenido se sustituye por `[UNSERIALIZABLE]` y nunca se exporta sin enmascarar. Para enmascarar con tu propia regla, usa `new pii.TextRedactor((text) => ...)` o implementa `pii.PiiRedactor`. El resto de esta página describe el SDK de Python.
:::

```bash
pip install "memtrace-ai[pii]"
python -m spacy download en_core_web_sm      # English
python -m spacy download es_core_news_md     # Spanish
```

El extra instala [Microsoft Presidio](https://microsoft.github.io/presidio/) y spaCy. El modelo de lenguaje es una descarga aparte porque es grande. No se carga nada a menos que lo pidas: `import memtrace` nunca importa nada de esto.

::: tip ¿Usas uv?
`python -m spacy download` necesita pip, que los entornos de uv no incluyen. Instala directamente el wheel del modelo:

```bash
uv pip install "es-core-news-md @ https://github.com/explosion/spacy-models/releases/download/es_core_news_md-3.8.0/es_core_news_md-3.8.0-py3-none-any.whl"
```

O decláralo como dependencia en tu `pyproject.toml` con la misma URL.
:::

## Actívalo {#turn-it-on}

::: code-group

```python [Python]
from memtrace import init_tracer
from memtrace import pii

init_tracer(redact=pii.PresidioRedactor(language="es"))
```

```ts [TypeScript]
import { initTracer, pii } from "@memtrace-ai/sdk";

initTracer({ redact: await pii.PresidioRedactor.create({ language: "es", url: "http://localhost:5002" }) });
```

:::

Con `MEMTRACE_CAPTURE_CONTENT=true`, un span que habría almacenado

```text
Hola, soy María García, mi DNI es 12345678Z y mi correo maria@example.com
```

se exporta como

```text
Hola, soy ****, mi DNI es **** y mi correo ****
```

Toda máscara es el mismo `****` fijo, sea cual sea el tipo o la longitud del dato. Es la misma máscara que MemTrace usa para los secretos, y la plataforma también la aplica (consulta más abajo).

Se ejecuta en cada span antes de exportarlo, lo haya creado quien lo haya creado: tus funciones con `@trace_step`, LangChain, Pydantic AI o cualquier librería autoinstrumentada. La estructura se conserva: en una lista de mensajes de chat solo se reescribe el texto; los roles, los recuentos de tokens y los ID no se tocan.

`PresidioRedactor` carga el modelo cuando lo creas, así que un extra o un modelo que falte provoca un fallo al arrancar, no un fallo silencioso más tarde:

- sin el extra `pii`: `ImportError`
- modelo no descargado: `RuntimeError` con el comando `spacy download` exacto que hay que ejecutar

## Qué detecta {#what-it-detects}

De forma predeterminada: `PERSON`, `EMAIL_ADDRESS`, `PHONE_NUMBER`, `CREDIT_CARD`, `IBAN_CODE`, `IP_ADDRESS`, `CRYPTO`, `MEDICAL_LICENSE`, `US_SSN`, `US_PASSPORT`, `US_ITIN`, `US_DRIVER_LICENSE`, `US_BANK_NUMBER`, `UK_NHS`, y para español `ES_NIF` y `ES_NIE`.

Las ubicaciones, organizaciones, fechas y URL están **desactivadas por defecto**: son habituales en textos inofensivos (a un agente del tiempo al que se le pregunta por «San Francisco» se le enmascararían todas las traces). Pídelas si las necesitas.

## Opciones {#options}

```python
pii.PresidioRedactor(
    language="es",
    entities=["PERSON", "EMAIL_ADDRESS", "LOCATION"],  # replace the default list
    score_threshold=0.5,  # mask only findings at least this confident (0-1)
    models={"es": "es_core_news_lg"},  # a larger model than the default
    allow_list=["Acme", "MemTrace"],  # exact strings that are never masked
)
```

| Opción | Valor predeterminado | Notas |
|---|---|---|
| `language` | `"en"` | Un idioma por redactor. `"en"` y `"es"` funcionan sin más; para otros pasa `models` |
| `entities` | la lista anterior | Cualquier [entidad de Presidio](https://microsoft.github.io/presidio/supported_entities/) que admita el idioma |
| `score_threshold` | `0.4` | Súbelo para enmascarar menos (menos falsos positivos), bájalo para enmascarar más |
| `models` | `en_core_web_sm`, `es_core_news_md` | Cualquier nombre de modelo de spaCy por idioma. Los modelos más grandes (`lg`, `trf`) encuentran mejor los nombres pero usan más memoria y tiempo |
| `allow_list` | ninguno | Nombres de empresas o productos que parecen personas o lugares |

## Precisión y coste {#accuracy-and-cost}

- **No es perfecto.** Los nombres se encuentran con un modelo estadístico, así que algunos se escapan y algunas palabras normales se enmascaran (el modelo español pequeño, por ejemplo, enmascara «Hola» como si fuera una persona, y por eso el predeterminado es el mediano). Prueba un modelo más grande y ajusta `score_threshold` y `allow_list` con tu propio tráfico, y después revisa traces reales en el dashboard antes de fiarte.
- **Velocidad.** Unos pocos milisegundos por cada texto distinto con los modelos predeterminados. Los resultados se cachean por texto, así que un historial de conversación que se reenvía en cada turno se analiza una sola vez. Se ejecuta en el hilo del exportador en segundo plano, no en la ruta de la petición de tu agente; con un tráfico muy alto la cola de exportación puede acumularse (consulta `MEMTRACE_BATCH_MAX_QUEUE_SIZE`).
- **Idioma.** El texto en un idioma distinto del configurado se analiza con el modelo equivocado. Lo que suele escaparse son los nombres en textos que mezclan idiomas.
- **Los ids de sesión no se anonimizan.** Los ids de `session("...")` aparecen en las URL del dashboard; usa un id opaco, nunca un email ni un nombre.

## Tus propias reglas {#your-own-rules}

`PresidioRedactor` es una implementación de la interfaz `PiiRedactor` que acepta `init_tracer(redact=...)`. Para conectar cualquier otro detector, o un par de expresiones regulares, envuelve una función `str -> str` en `TextRedactor`. Aplica tu función a todas las cadenas del contenido del span y conserva la estructura:

```python
import re
from memtrace import init_tracer
from memtrace import pii

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
init_tracer(redact=pii.TextRedactor(lambda text: EMAIL.sub("<email>", text)))
```

Para un detector que no sea una simple función de texto, crea una subclase de `PiiRedactor` e implementa `redact(value)`, que recibe texto o datos compatibles con JSON y devuelve lo que se debe conservar. No se acepta una función sin más: el redactor tiene que declarar la interfaz que implementa.

Si tu redactor lanza una excepción, MemTrace exporta un marcador de posición en lugar del contenido original: un error en un redactor nunca filtra datos. Consulta [Configuración](./configuration#redaction) para ver cómo encajan el enmascarado de secretos incorporado y este hook.
