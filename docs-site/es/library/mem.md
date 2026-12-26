# Mem: lecciones y correcciones a partir de fallos recurrentes

El worker de descubrimiento de MemTrace encuentra **reglas que explican fallos recurrentes** de tu agente (se muestran en Analytics › Learning, con la frecuencia con la que falla cada una por versión de prompt). `memtrace.mem` convierte uno de esos hallazgos en una **lección** breve o en un **borrador de prompt**, escrito por **tu propio LLM**: MemTrace nunca guarda la key de tu proveedor.

```python
from memtrace import mem
from memtrace.adapters.outbound.llm.anthropic_client import (
    AnthropicJudgeClient,
)  # pip install "memtrace-ai[eval]"

llm = AnthropicJudgeClient()
finding = mem.findings()[0]  # the last discovery run of this agent

lesson = mem.distill(finding, llm)  # one reviewable instruction
print(lesson.title, "→", lesson.guidance)

saved = mem.save(lesson)  # proposed in MemTrace, waiting for a person
print(saved.lesson_id, saved.status)  # "proposed"

draft = mem.propose_fix(
    finding, "weather-system", llm
)  # saved as a draft of that prompt
print(f"Draft v{draft.version} saved: review it in MemTrace")
```

- `mem.findings()` devuelve los hallazgos con la regla, la tasa de fallo, el paso y el error donde se rompe, la ocurrencia por versión de prompt e ids de traces de ejemplo. `since=` / `until=` (fechas ISO) acotan el rango.
- `mem.distill(finding, llm)` devuelve una `Lesson` (`title`, `guidance`, `situation`, `failure`, `rationale`, el `match` y las traces de ejemplo como evidencia). Una respuesta que no sea JSON válido, esté vacía o sea demasiado larga lanza `LessonError`.
- `mem.save(lesson)` la propone en MemTrace (estado `proposed`) con las métricas del hallazgo y las traces de ejemplo. Una persona la revisa y una persona técnica la aprueba; **nada llega al agente hasta que está aprobada y activada**. `match` indica cuándo se aplica la lección (`{"tools": [...]}`, también `errorCategories` e `intents`) y por defecto es la herramienta donde se rompe el hallazgo, tomada del hallazgo y no del modelo. Si el hallazgo no tiene herramienta (un fallo silencioso o un error del modelo), pásalo: `mem.save(lesson, match={"intents": ["booking"]})`. Hay una lección por hallazgo: guardarla de nuevo lanza `MemSourceError`, también después de que alguien la haya descartado.
- **`source=`**: `findings` y `save` leen de MemTrace y escriben en él de forma predeterminada. Pasa cualquier `MemSource` (una subclase que implemente `findings`, `save_lesson` y `close`) para usar otro almacén, o `mem.InMemoryMemSource([...])` para trabajar en local y en tests.
- `mem.propose_fix(finding, name, llm)` destila la lección y la aplica al prompt con el mismo flujo que [`prompts.propose_fix`](prompts#propose-a-fix-with-your-own-model): un **borrador** con las traces de ejemplo como origen. Una persona lo prueba y lo publica; sigue pasando por la política de promoción.
- **Qué ve el modelo**: solo el hallazgo (regla, recuentos, paso decisivo, error normalizado), nunca una trace ni el mensaje de un usuario. La lección es texto generado y nunca cita a usuarios.
- No todos los hallazgos son un problema del prompt: un rate limit o una key caducada se arreglan fuera del prompt. Revisa el hallazgo antes de proponer una corrección.

## Learning en el dashboard {#learning-in-the-dashboard}

**Analytics › Learning** muestra los problemas encontrados, las reglas pendientes de revisión y las reglas que ya tienes.

- **Comprobar Mem** muestra lo que Mem necesita para aprender del agente en el periodo elegido: conversaciones, entorno, una señal de cómo terminó cada run (en la mitad o más), un análisis diario y un modelo de IA.
- En un problema, **Suggest a rule** redacta una con el modelo de IA de tu organización (Settings › AI model). Solo se envía el hallazgo (regla, recuentos, paso que falla y error), nunca una trace. No se guarda nada hasta que pulsas Save.
- Sin modelo de IA, **Write it myself** abre el mismo formulario, y **Draft it from your own code** muestra el código de `memtrace.mem` para ese problema.
- **Approve** pregunta dónde empieza la regla (`dev`, `pre` o `pro`). Puedes activar o desactivar cada entorno, pausarlos todos o retirar la regla. Editar el texto la devuelve a revisión y la desactiva.
- Un rate limit o un timeout no se arreglan con una regla, así que el problema ofrece en su lugar una alerta.

## Usa las reglas en tu agente {#use-the-rules-in-your-agent}

Pon `{{lessons}}` en tu prompt y rellénalo con las reglas activas en el entorno del agente:

```python
from memtrace import lessons, prompts

prompt = prompts.get("weather-system")
rules = lessons.get(tools=["get_forecast"])  # every filter is optional
system = prompt.compile(city=city, lessons=rules.text)
```

```ts
import { lessons, prompts } from "@memtrace-ai/sdk";

const rules = await lessons.get({ tools: ["get_forecast"] });
const system = prompt.compile({ city, lessons: rules.text });
```

- `rules.text` tiene un `- regla` por línea y está vacío cuando no hay ninguna; `rules.items` tiene el `id`, `version`, `title` y `guidance` de cada regla.
- El entorno es `MEMTRACE_ENVIRONMENT`; pasa `environment=` para elegir otro. Filtros: `tools`, `intents`, `error_categories` (`errorCategories` en TypeScript). Sin filtros recibes todas las reglas activas; con ellos, las que coincidan con al menos uno. Como máximo 10 reglas y 2000 caracteres, primero las activadas más recientemente.
- Las respuestas se cachean durante un minuto. Si no se puede contactar con MemTrace, recibes las últimas reglas conocidas, o ninguna: nunca lanza excepciones.
- Llámalo dentro del turno para que la trace registre qué reglas se usaron (`memtrace.lessons`). En código asíncrono de Python usa `await lessons.aget(...)`.

## Prueba una regla antes de aprobarla {#try-a-rule}

En una regla sin aprobar, **Probar antes de activar** toma hasta 10 conversaciones que salieron mal y vuelve a enviar su primer mensaje a tu agente, en un entorno que no sea producción, con la regla puesta. Ves las dos respuestas y marcas si se arregló; las marcas no se guardan.

El agente necesita lo mismo que el [playground de prompts](prompts): un endpoint de chat en MemTrace, `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`, el middleware del override y llamar a `lessons.get()`. Sus herramientas se ejecutan de verdad. Estas ejecuciones no cuentan en Mem.

## ¿Está funcionando la regla? {#is-the-rule-working}

Para cada regla que procede de un problema detectado, MemTrace cuenta con qué frecuencia ocurre ese fallo en cada entorno antes y después de activar la regla.

- **Working**: ocurre como mucho la mitad de veces que antes.
- **Not working**: no baja tanto. Recibes un aviso en la campana; la regla sigue activa hasta que decidas.
- **Measuring**: menos de 30 conversaciones con la regla.
- **Not measured**: las reglas escritas a mano no tienen ningún fallo que contar.

«Antes» son los 30 días previos a activarla, o lo que se midió cuando se encontró el problema si hay muy pocas conversaciones. Volver a activarla o cambiar su texto reinicia la medición. Necesita `MEMTRACE_ENVIRONMENT` definida en tu agente.

## Dile a Mem cómo terminó un run {#tell-mem-how-a-run-ended}

Mem estima si un run ha fallado a partir de errores, bucles de reintentos, puntuaciones de evaluadores y 👍/👎. Un run **sin ninguna de esas señales es `unknown`**, no «ok»: de lo contrario, un agente que responde mal sin dar error parecería correcto y distorsionaría las reglas. Si tu agente conoce el resultado, ponlo en el span raíz de la trace (atributo de OpenTelemetry, en cualquier lenguaje):

```python
span.set_attribute("memtrace.outcome", "success")  # or "failure"
```

`success` y `failure` son los únicos valores; cualquier otro se ignora. Si la anotación contradice otra señal (el agente dice `success` pero un span falló, o un usuario votó 👎), el run se marca para revisión y queda fuera del descubrimiento hasta que una persona decida. El atributo no se almacena como contexto del run.

Necesita `pip install "memtrace-ai[eval]"`, `MEMTRACE_API_URL` (con el id del experimento) y `MEMTRACE_API_KEY`. Las lecciones se gestionan mediante los [endpoints de lecciones de Mem](../platform/api#mem-lessons-adr-104) (revisar, aprobar, editar como versión nueva).
