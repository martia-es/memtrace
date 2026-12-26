# Integraciones

## LangChain / LangGraph {#langchain-langgraph}

### Tracing {#tracing}

Hay dos opciones. Elige una.

**Manual (recomendada)**: adjunta el callback handler en cada llamada.

::: code-group

```python [Python]
from memtrace import init_tracer
from memtrace import MemTraceCallbackHandler

init_tracer(service_name="my-agent")
chain.invoke(x, config={"callbacks": [MemTraceCallbackHandler()]})
```

```ts [TypeScript]
import { initTracer } from "@memtrace-ai/sdk";
import { MemTraceCallbackHandler } from "@memtrace-ai/sdk/langchain";

initTracer({ serviceName: "my-agent" });
await chain.invoke(x, { callbacks: [new MemTraceCallbackHandler()] });   // thread_id is the conversation
```

:::

Requiere `pip install "memtrace-ai[langchain]"` (Python) o `npm install @langchain/core` (TypeScript, que no tiene modo automático).

**Automática (solo Python)**: instrumenta LangChain una vez, después de `init_tracer`.

```python
from memtrace import init_tracer
from memtrace import enable_langchain_instrumentation

init_tracer(service_name="my-agent")
enable_langchain_instrumentation()
chain.invoke(x)  # captured automatically
```

Requiere `pip install "memtrace-ai[langchain]"`. Es seguro volver a llamarla después de `shutdown()` e `init_tracer()` (notebooks, tests). No la combines con `MemTraceCallbackHandler`: cada run se trazaría dos veces. Los prompts y las respuestas solo se registran con la [captura de contenido](./configuration#privacy-and-content-capture) activada.

### Prompts desde el registro {#prompts-from-the-registry}

El tracing y los prompts son independientes: el callback handler o `enable_langchain_instrumentation()` registran lo que se ejecuta; el middleware de abajo decide con qué [prompt del registro](./prompts) se ejecuta el agente. Úsalos juntos para ver, en cada trace, qué versión la produjo.

Carga el prompt una vez (a nivel de módulo o en tu lifespan) y pasa el middleware al agente. Sustituye el mensaje de sistema en **cada llamada al modelo** por la versión vigente en ese momento, así que el agente se construye una vez y sigue su tag:

```python
from langchain.agents import create_agent
from memtrace import prompts
from memtrace import prompt_middleware

weather = prompts.get("weather-system")  # follows the tag of MEMTRACE_ENVIRONMENT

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

- **Variables.** Cada argumento con nombre rellena una `{{variable}}` del prompt. Un valor simple es fijo; una función se llama con el `ModelRequest` de LangChain en cada llamada, así que puede leer el estado o el contexto del run. Una variable que falte lanza `MissingVariableError`.
- **No pases además `system_prompt=`**: el middleware sustituye el mensaje de sistema.
- **Síncrono y asíncrono.** Funciona con `invoke` y `ainvoke`.
- **Traces.** El nombre y la versión del prompt se escriben en el span actual, así que puedes filtrar en MemTrace las traces de una versión.
- **Versión.** Fija una con `prompts.get("weather-system", version=3)` o un tag con `tag="pro"`; consulta [qué versión sigue](./prompts#which-version-does-it-follow).

Requiere `pip install "memtrace-ai[langchain]"` (LangChain 1.x, Python 3.11+).

Para una cadena hecha a mano (LCEL) no hay middleware: resuelve el prompt dentro de la cadena, cuando se ejecuta, nunca al construirla:

```python
chain = (
    RunnableLambda(
        lambda q: [SystemMessage(weather.compile(city="Sevilla")), HumanMessage(q)]
    )
    | model
)
```

### Grafos de LangGraph {#langgraph-graphs}

Un grafo que construyes con `StateGraph` se traza como cualquier otro run de LangChain, y cada nodo aparece como un paso con `memtrace.framework=langgraph`. El propio grafo es el run raíz y todos sus spans llevan `memtrace.framework=langgraph`. El `thread_id` que pasas en `config["configurable"]` se convierte en el id de conversación (session), así que un hilo con checkpoint es una sola conversación en MemTrace. Resuelve el prompt **dentro del nodo**, para que cada run use la versión vigente en ese momento:

```python
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import END, START, MessagesState, StateGraph
from memtrace import init_tracer, prompts
from memtrace import enable_langchain_instrumentation

init_tracer(service_name="my-agent")
enable_langchain_instrumentation()

weather = prompts.get("weather-system")  # load once, outside the graph


def call_model(state: MessagesState) -> dict:
    system = SystemMessage(weather.compile(city="Sevilla"))  # at run time, in memory
    return {"messages": [model.invoke([system, *state["messages"]])]}


graph = StateGraph(MessagesState)
graph.add_node("call_model", call_model)
graph.add_edge(START, "call_model")
graph.add_edge("call_model", END)
app = graph.compile()  # built once

app.invoke({"messages": [HumanMessage("¿Lloverá mañana?")]})
```

- No llames a `weather.compile(...)` al construir el grafo ni pongas su resultado en el estado al arrancar: eso congela la versión. Llámalo en el nodo.
- Sin `enable_langchain_instrumentation()`, pasa el handler en cada run: `app.invoke(x, config={"callbacks": [MemTraceCallbackHandler()]})`.
- Para agrupar los turnos de un hilo en una sola [conversación](./conversations), envuélvelos en `with session("thread-id"):`.
- Si el grafo es un agente `create_agent`, usa en su lugar el [middleware](#prompts-from-the-registry).

## Pydantic AI {#pydantic-ai}

### Tracing {#tracing-1}

```python
from memtrace import init_tracer
from memtrace import enable_pydantic_ai_instrumentation

init_tracer(service_name="my-agent")
enable_pydantic_ai_instrumentation()
```

Requiere `pip install "memtrace-ai[pydantic-ai]"` (o `pydantic-ai`). Los spans van al tracer configurado por `init_tracer`; no hay más cambios en el código. Envuelve los runs en `with session("conversation-id"):` para agruparlos en una sola [conversación](./conversations). Sus spans de agente, LLM y herramienta se etiquetan con los mismos tipos de paso que tus propios pasos.

### Prompts desde el registro {#prompts-from-the-registry-1}

Pydantic AI no tiene un helper específico de MemTrace: `instructions` acepta una función y la evalúa en cada run, y el handle del prompt te da una. Construye el agente una vez y seguirá su tag:

```python
from pydantic_ai import Agent
from memtrace import prompts

weather = prompts.get("weather-system")

agent = Agent(
    model, instructions=weather.as_callable(city="Sevilla")
)  # built once, in the lifespan
```

`as_callable(**variables)` devuelve una función que llama a `compile()` cada vez, por lo que los valores son fijos. Cuando una variable depende del run (el usuario, el idioma, una dependencia), escribe tú la función y llama a `compile()` dentro:

```python
agent = Agent(model, deps_type=Deps)


@agent.instructions
def system(ctx: RunContext[Deps]) -> str:
    return weather.compile(city=ctx.deps.city)
```

- **No pases `weather.compile(...)` como `instructions=`** al construir el agente: eso congela la versión de ese momento.
- `compile()` funciona en memoria (sin red), así que no añade latencia al run, y escribe el nombre y la versión del prompt en el span actual: las traces del run muestran qué versión las produjo.
- Una variable que falte lanza `MissingVariableError`. Fija una versión o un tag con `prompts.get(..., version=3)` / `tag="pro"`.

Requiere `pip install "memtrace-ai[pydantic-ai,eval]"`. Consulta [Prompts](./prompts) para [evaluar una versión antes de promocionarla](./prompts#evaluate-a-version-before-promoting-it), probarla en el agente real y arrancar mientras MemTrace está caído.

Las funciones `enable_*` lanzan `ImportError` cuando falta su extra; ninguna otra llamada de MemTrace lanza excepciones.

## OpenAI Agents SDK {#openai-agents-sdk}

El Agents SDK tiene su propio tracing: cada run es una trace formada por spans de agente, modelo, herramienta, handoff y guardrail. Una sola llamada los envía todos a MemTrace, después de `init_tracer`:

::: code-group

```python [Python]
import memtrace
from memtrace import enable_openai_agents_instrumentation

memtrace.init_tracer(service_name="my-agent")
enable_openai_agents_instrumentation()
```

```ts [TypeScript]
import { initTracer } from "@memtrace-ai/sdk";
import { enableOpenAIAgentsInstrumentation } from "@memtrace-ai/sdk/openai-agents";

initTracer({ serviceName: "my-agent" });
enableOpenAIAgentsInstrumentation();
```

:::

Requiere `pip install "memtrace-ai[openai-agents]"` (Python) o `npm install @openai/agents` (TypeScript). Es seguro llamarla más de una vez.

| En el Agents SDK | En MemTrace |
|---|---|
| Workflow (`trace(...)`) | Paso raíz. Su `group_id` es el id de conversación de todos los spans, así que pasa ahí tu propio id de hilo para agrupar turnos |
| Agent, turn, task | Pasos (`chain`) |
| Llamada al modelo (`response` o `generation`) | Paso `llm` con modelo, tokens y, con la captura de contenido activada, los mensajes |
| Function tool | Paso `tool` con argumentos y resultado; `memtrace.mcp_server` cuando la herramienta se ejecuta en un servidor MCP |
| Handoff, guardrail | Pasos llamados `handoff: A -> B` y `guardrail: name` |

Todos los spans llevan `memtrace.framework=openai-agents`. Los tokens solo se cuentan en las llamadas al modelo, nunca en turns ni tasks, así que los costes no se suman dos veces. Los prompts y las respuestas solo se registran con la [captura de contenido](./configuration#privacy-and-content-capture) activada.

De forma predeterminada, el Agents SDK sigue subiendo además sus traces al dashboard de OpenAI. Pasa `enable_openai_agents_instrumentation(keep_openai_export=False)` para enviarlas solo a MemTrace.

## Combinar con tus propios pasos {#mixing-with-your-own-steps}

Los spans de las integraciones se anidan bajo un `@trace_step` o `session(...)` que los envuelva, así que puedes trazar a mano el agente exterior y dejar que el framework rellene el interior.
