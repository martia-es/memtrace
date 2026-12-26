# Prompts

Lee los prompts de tu agente desde el [registro de MemTrace](../platform/prompts) en lugar de escribirlos en el código. Así, la versión de cada entorno es un tag que mueves en MemTrace (sin redesplegar), y cada trace te dice qué versión la produjo.

::: code-group

```python [Python]
from memtrace import prompts

weather = prompts.get("weather-system")  # load once: module level or your lifespan


def answer(city: str) -> str:
    system = weather.compile(city=city)  # on every request: in memory, no network
    return run_agent(system, ...)
```

```ts [TypeScript]
import { prompts } from "@memtrace-ai/sdk";

const weather = await prompts.get("weather-system");   // load once: async here

async function answer(city: string) {
  const system = weather.compile({ city });             // on every request: in memory, compile() is synchronous
  return runAgent(system, /* ... */);
}
```

:::

Necesita `pip install "memtrace-ai[eval]"`, `MEMTRACE_API_URL` (con el id del experimento, como en la [evaluación offline](./evaluation#send-them-to-memtrace-dataset-id)) y `MEMTRACE_API_KEY`. El prompt tiene que pertenecer a ese agente en MemTrace (crearlo desde la página **Prompts** del agente ya lo hace).

::: tip TypeScript
Para permitir que el [playground](../platform/prompts) pruebe una versión en el agente real, monta `prompts.promptOverrideMiddleware()` después de tu body parser.
:::

## `get()` devuelve un handle, no texto {#get-returns-a-handle-not-text}

Los agentes suelen cargar sus prompts una vez al arrancar. Una cadena cargada entonces quedaría congelada hasta el siguiente reinicio, así que `get()` devuelve un **handle** que sigue la versión:

- **`compile()` no toca la red.** Lee la versión que ya está en memoria y rellena las `{{variables}}`. Medido con un span activo: unos 20 µs (p50) y menos de 0,1 ms (p99); los tests del SDK lo mantienen por debajo de 1 ms.
- **Mover un tag llega al agente por sí solo.** Un hilo en segundo plano consulta a MemTrace cada 30 segundos (un tag sin cambios cuesta un `304` vacío), así que apuntar `pro` a otra versión en MemTrace cambia lo que usa el agente en segundos, sin reiniciar.
- **Que MemTrace esté caído no detiene el agente.** Se sigue sirviendo la última versión que tenía. Cuando el agente *arranca* y no puede contactar con MemTrace, usa la [caché en disco](#start-while-memtrace-is-down) o tu `default=`.

```python
weather.version  # number of the version in use now
weather.content  # its raw text, with {{variables}}
weather.compile(city="Sevilla")
```

`compile()` lanza `MissingVariableError` si el prompt usa una variable que no has pasado (enumera todas las que faltan). Las variables sobrantes se ignoran, y los valores se insertan como texto: un valor que contenga `{{other}}` no se vuelve a expandir.

## ¿Qué versión sigue? {#which-version-does-it-follow}

| Llamada | Sigue |
|---|---|
| `prompts.get("weather-system")` | el tag con el mismo nombre que `MEMTRACE_ENVIRONMENT` (`dev`, `pre`, `pro`) |
| `prompts.get("weather-system", tag="pro")` | ese tag, sea cual sea el entorno |
| `prompts.get("weather-system", version=3)` | la versión 3 para siempre |

Un prompt, tag o versión que no existe lanza `PromptNotFoundError` **al arrancar**, incluso si has dado un `default=`: es un error, no una caída. Pedir dos veces el mismo prompt devuelve el mismo handle.

## Frameworks que congelan el prompt {#frameworks-that-freeze-the-prompt}

Si pasas el resultado de `compile()` al construir el agente, la versión queda congelada en él. Da al framework una función en su lugar, para que el texto se resuelva en cada run. `handle.as_callable(**variables)` devuelve una.

**Pydantic AI**: `instructions` acepta una función y la evalúa en cada run (probado con la librería real):

```python
agent = Agent(
    model, instructions=weather.as_callable(city="Sevilla")
)  # built once, in the lifespan
```

**LangChain / LangGraph** (`create_agent`, LangChain 1.x): usa el middleware. Sustituye el mensaje de sistema del agente en cada llamada al modelo por la versión vigente en ese momento, así que el agente se construye una vez y sigue el tag:

```python
from langchain.agents import create_agent
from memtrace import prompt_middleware

agent = create_agent(
    model,
    tools,
    middleware=[
        prompt_middleware(
            weather, city=lambda request: request.runtime.context.city, tone="friendly"
        )
    ],
)
```

Un valor que sea una función (como `city` arriba) se llama con el `ModelRequest` de LangChain en cada llamada, así que una variable puede venir del estado o del contexto del run; los demás valores son fijos. El middleware *sustituye* el mensaje de sistema: no pases además `system_prompt=`. Funciona con `invoke` y `ainvoke`. Necesita `pip install "memtrace-ai[langchain]"` (LangChain 1.0, Python 3.10+).

Para una cadena hecha a mano (LCEL), resuelve el prompt dentro de ella, cuando se ejecuta:

```python
chain = (
    RunnableLambda(
        lambda q: [SystemMessage(weather.compile(city="Sevilla")), HumanMessage(q)]
    )
    | model
)
```

## Evalúa una versión antes de promocionarla {#evaluate-a-version-before-promoting-it}

Si el prompt tiene una [política de promoción](../platform/prompts#promotion-policy-evaluate-before-you-promote), `pre` y `pro` solo aceptan una versión cuya evaluación offline haya pasado. Para que MemTrace sepa qué versión usó una evaluación, ejecútala **en un proceso donde el agente lea el prompt a través de `memtrace.prompts`**, llamando a `compile()` dentro del paso que evalúa `run_experiment`:

```python
weather = prompts.get("weather-system", version=7)  # the version you want to promote


def task(*, item):
    with memtrace.trace_step_context("turn", step_type="agent"):
        return run_agent(
            weather.compile(city=item.input["city"]), item.input["question"]
        )


run_experiment(
    data="<dataset id>", task=task, evaluators=[...], name="v7 before promoting"
)
```

Fijar `version=` garantiza que todos los elementos del run usaron esa versión. Un run que mezcla versiones no cuenta para ninguna.

## Prueba una versión en el agente real {#try-a-version-in-the-real-agent}

La pestaña **Try it** de MemTrace ejecuta una versión del prompt en *tu agente en marcha* (con sus herramientas y su conocimiento) para un mensaje, sin mover ningún tag. Para ello, el agente que no sea de producción tiene que aceptar la petición:

1. Lee el prompt con `memtrace.prompts` (como arriba).
2. Define `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true` (desactivada por defecto; no la definas en producción).
3. Instala el middleware, para que el token que envía MemTrace llegue a tus prompts:

```python
from memtrace import prompts

app = FastAPI(...)
app.add_middleware(prompts.PromptOverrideMiddleware)  # any ASGI app: FastAPI, Starlette, Quart…
```

Sin ASGI (Flask, Django, un worker de cola), envuelve tú la gestión de la petición:

```python
with prompts.override(request.headers.get("x-memtrace-prompt-override")):
    answer = run_agent(...)
```

Cómo funciona: MemTrace llama al endpoint de chat de tu agente con un token que vive dos minutos. Cuando tu código llama a `compile()`, el SDK presenta el token a MemTrace (con tu API key) y usa la versión que este concede **solo para esa petición**; la siguiente petición vuelve al tag. Un token que MemTrace no reconoce, uno de otro agente o prompt, o que MemTrace no esté accesible: en todos los casos se sirve la versión normal, de modo que una prueba nunca puede romper una petición. Los spans de la prueba llevan `memtrace.playground=true` y no cuentan como [evidencia](../platform/prompts#evidence-what-each-version-did) ni para el gate de promoción.

## Propón una corrección con tu propio modelo {#propose-a-fix-with-your-own-model}

Cuando un prompt falla en casos reales, puedes pedir a un modelo que proponga un cambio y guardarlo en MemTrace como **borrador** para que lo revise una persona. El modelo es **tuyo**: una subclase de `evaluation.LLMClient` que implemente `complete(system=..., prompt=..., model=...)` (la misma interfaz que usan los [jueces LLM](./evaluation#llm-as-judge-evaluators), por ejemplo `AnthropicJudgeClient`). MemTrace nunca ve la key de tu proveedor.

```python
from memtrace import prompts
from memtrace.adapters.outbound.llm.anthropic_client import (
    AnthropicJudgeClient,
)  # pip install "memtrace-ai[eval]"

draft = prompts.propose_fix(
    "weather-system",
    [
        prompts.FixCase(
            input="¿Lloverá en Sevilla?",
            error="429 Too Many Requests",
            output=None,
            trace_id="ab12…",
        )
    ],
    AnthropicJudgeClient(),
)
print(f"Draft v{draft.version} saved: review it in MemTrace")
```

- Lee la versión que el agente sigue ahora, pide al modelo que la cambie lo menos posible para que los casos salgan bien y guarda el resultado como borrador, con los fallos como origen.
- **Rechaza las propuestas inutilizables** (`FixProposalError`) y no guarda nada: una respuesta que no sea JSON válido, una idéntica al prompt actual o una que **cambie las `{{variables}}`** (el agente fallaría en su primera petición).
- No se publica ni se promociona nada. El borrador no recibe ningún tag; una persona lo prueba en el agente real, lo publica y sigue pasando por la política de promoción.
- Los casos se envían a tu proveedor del modelo, como cualquier prompt que le mandes. Si eso importa, elimina antes los datos personales; se envían como máximo 10 casos de 1500 caracteres.
- `prompts.save_draft(name, content, rationale=..., trace_ids=[...])` guarda un borrador que hayas escrito tú. Ambos necesitan `pip install "memtrace-ai[eval]"`, `MEMTRACE_API_URL` y `MEMTRACE_API_KEY`, y el prompt debe pertenecer al agente.

Para evaluar un borrador antes de publicarlo, léelo por número en el proceso que ejecuta la evaluación: `prompts.get("weather-system", version=7)` (registra un aviso de que es un borrador).

## Vincula las traces con la versión del prompt {#link-traces-to-the-prompt-version}

Cada `compile()` escribe `memtrace.prompt.name` y `memtrace.prompt.version` en el **span actual**, así que llámalo dentro del paso que usa el prompt (un `trace_step`, o dentro de un run autoinstrumentado). En MemTrace puedes filtrar después las traces y los spans de una versión (`promptName` / `promptVersion` en la [Query API](../platform/api)). Fuera de cualquier span no se escribe nada y nada falla. El texto de `default=` no tiene versión, así que nunca se escribe.

## El dashboard muestra lo que realmente se ejecuta {#the-dashboard-shows-what-really-runs}

El SDK indica a MemTrace qué versión usa cada prompt del agente (cada 5 minutos, y justo después de que se mueva un tag), junto con `MEMTRACE_ENVIRONMENT`. La página del prompt muestra, por entorno, **la versión que se está ejecutando** y si ya está al día con su tag. Define `MEMTRACE_ENVIRONMENT` con la clave del entorno (`dev`, `pre`, `pro`) para que se informe en el sitio correcto.

## Arrancar mientras MemTrace está caído {#start-while-memtrace-is-down}

Define `MEMTRACE_PROMPT_CACHE_DIR` con un directorio y el SDK guardará allí la última versión que sirvió de cada prompt. Si el agente se reinicia mientras MemTrace no está accesible, arranca desde ese fichero. Sin caché, se usa `default=`:

```python
weather = prompts.get(
    "weather-system", default="You are a weather assistant for {{city}}."
)
```

El handle abandona el valor por defecto en cuanto MemTrace responde (reintenta cada pocos segundos). Sin caché y sin valor por defecto, `get()` lanza `PromptUnavailableError`. El valor por defecto también te permite ejecutar en local sin ninguna `MEMTRACE_API_URL`.

## En código asíncrono {#in-async-code}

`get()` espera a MemTrace (3 segundos como máximo). En un `lifespan` de FastAPI, usa la versión asíncrona para no bloquear el event loop:

```python
weather = await prompts.aget("weather-system")
```

## Configuración {#configuration}

| Variable | Valor predeterminado | Significado |
|---|---|---|
| `MEMTRACE_ENVIRONMENT` | ninguno | Entorno de este agente; el tag que se sigue por defecto y dónde se informa su uso |
| `MEMTRACE_PROMPT_REFRESH_SECONDS` | `30` | Cada cuánto se comprueba un tag seguido |
| `MEMTRACE_PROMPT_USAGE_SECONDS` | `300` | Cada cuánto se informa de la versión en uso |
| `MEMTRACE_PROMPT_TIMEOUT_SECONDS` | `3` | Timeout de cada llamada a MemTrace |
| `MEMTRACE_PROMPT_CACHE_DIR` | ninguno | Directorio para las últimas versiones conocidas |

Los prompts siguen funcionando con `MEMTRACE_ENABLED=false`: eso solo desactiva el tracing.
