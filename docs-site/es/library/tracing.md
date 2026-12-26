# Trazar pasos

## `init_tracer` / `initTracer` {#init-tracer-inittracer}

::: code-group

```python [Python]
init_tracer(
    service_name=None,  # service.name; defaults to MEMTRACE_SERVICE_NAME
    endpoint=None,  # OTLP endpoint
    protocol=None,  # "http/protobuf" (default) or "grpc" (needs memtrace-ai[grpc])
    headers=None,  # e.g. {"authorization": "Bearer mtk_..."}
    span_ttl_seconds=None,  # closes orphaned spans
)
```

```ts [TypeScript]
initTracer({
  serviceName: "my-agent",   // service.name; defaults to MEMTRACE_SERVICE_NAME
  endpoint: undefined,       // OTLP/HTTP endpoint
  headers: { authorization: "Bearer mtk_..." },
  redact: undefined,         // a pii.PiiRedactor for personal data, see Personal data (PII)
});
```

:::

Es idempotente y nunca lanza excepciones. Cada argumento recurre a una [variable de entorno](./configuration) `MEMTRACE_*`. Con `MEMTRACE_ENABLED=false`, todo el SDK es un no-op.

## `@trace_step` / `traceStep` {#trace-step-tracestep}

::: code-group

```python [Python]
@trace_step(name="lookup", step_type="tool")
def lookup(key: str) -> str: ...
```

```ts [TypeScript]
const lookup = traceStep(async (key: string): Promise<string> => { /* ... */ }, { name: "lookup", stepType: "tool" });

// or wrap a block instead of a function
await withStep("lookup", "tool", async () => { /* ... */ });
```

:::

Funciona con funciones y métodos, síncronos o `async` (en TypeScript, `traceStep` envuelve una función y `withStep` un bloque, ambos síncronos o asíncronos, y un error lanzado marca el paso como fallido). `name` es por defecto el nombre de la función. Los spans creados dentro de la función, incluidos los de LangChain o librerías autoinstrumentadas, se convierten en hijos del paso.

`step_type` es uno de:

| Valor | Significado |
|---|---|
| `llm` | Llamada a un modelo |
| `tool` | Ejecución de una herramienta |
| `agent` | Invocación de un agente |
| `retriever` | Paso de recuperación |
| `embedding` | Llamada de embeddings |
| `chain` | Cualquier otra cosa (predeterminado) |

Dentro de un paso `retriever`, `memtrace.record_retrieved_chunks(documents)` registra lo que devolvió la recuperación (cadenas, dicts con `text` / `id` / `source` / `score`, o documentos de LangChain; el orden de la lista es el ranking). El recuento se registra siempre; el texto de los fragmentos solo cuando la captura de contenido está activada. Los retrievers de LangChain lo hacen automáticamente.

## `trace_step_context` {#trace-step-context}

Lo mismo para un bloque en lugar de una función:

```python
from memtrace import trace_step_context

with trace_step_context("rank_results", step_type="chain") as run_id:
    ...
```

## `trace_llm_call` / `traceLlmCall` {#trace-llm-call-tracellmcall}

Registra atributos GenAI estandarizados en el span **actual**. Llámalo dentro de un paso.

::: code-group

```python [Python]
trace_llm_call(
    "openai",
    "gpt-4o",  # provider and model; everything else is keyword-only
    operation="chat",
    input_messages=[...],
    output_messages=[...],
    input_tokens=180,
    output_tokens=52,
    response_model=None,
    response_id=None,
    finish_reasons=(),
    temperature=None,
    max_tokens=None,
    top_p=None,
    frequency_penalty=None,
    presence_penalty=None,
    attributes=None,  # extra span attributes
)
```

```ts [TypeScript]
traceLlmCall("openai", "gpt-4o", {   // provider and model, then the options
  inputMessages: [/* ... */], outputMessages: [/* ... */],
  inputTokens: 180, outputTokens: 52,
});
```

:::

Todos los puntos de entrada del tracing (`trace_step`, `trace_step_context`, `trace_llm_call`) aceptan además `service=`, el objeto que devuelve `init_tracer()`, cuando necesitas un tracer distinto del global.

Los recuentos de tokens alimentan las métricas de tokens del dashboard. Los mensajes solo se almacenan cuando la [captura de contenido](./configuration#privacy-and-content-capture) está activada.

## Herramientas MCP {#mcp-tools}

Una herramienta servida por un servidor MCP se ve como cualquier otra herramienta en un span. Para que MemTrace sepa de qué servidor procede, el span lleva `memtrace.mcp_server`; la pestaña *Connections* del asistente muestra entonces el servidor y su uso.

Es automático, sin cambiar nada en tu código, en estos casos:

| Framework | Qué da nombre al servidor |
|---|---|
| Pydantic AI | El `id` del toolset (o, si no tiene, el nombre que anuncia el servidor) |
| OpenAI Agents SDK (Python y TypeScript) | El nombre del servidor |
| LangChain / LangGraph con `langchain-mcp-adapters` (Python) | La clave del servidor en `MultiServerMCPClient` |
| LangChain.js / LangGraph.js con `@langchain/mcp-adapters` | La clave del servidor en `MultiServerMCPClient` (no con `loadMcpTools`) |

En Python, haz `import memtrace` antes de cargar las herramientas MCP. Con Pydantic AI, da un `id` a tus toolsets:

```python
MCPToolset("https://weather.example/mcp", id="weather-mcp")
```

Con cualquier otra configuración, o con una herramienta que envuelvas tú, defínelo en el paso:

```python
@trace_step(
    name="get_forecast",
    step_type="tool",
    attributes={"memtrace.mcp_server": "weather-mcp"},
)
def get_forecast(city: str) -> str: ...
```

Solo se registra el nombre, nunca la URL ni las credenciales del servidor.

## Llamadas a otros agentes {#calls-to-other-agents}

Un span que llama a otro agente lleva `memtrace.peer_agent` con su nombre, y la pestaña *Connections* lo muestra.

| Automático | Cómo |
|---|---|
| Subagentes en el mismo proceso | Pydantic AI (un run de agente dentro de otro), LangChain / LangGraph con el callback handler de MemTrace (`create_agent(name=…)`), OpenAI Agents SDK (agentes como herramientas y handoffs) |
| Agentes remotos por A2A | `a2a-sdk` (Python, después de `init_tracer()`) y `@a2a-js/sdk` (TypeScript, después de `initTracer()`): un span por mensaje, con el nombre tomado de la agent card |

Los subagentes **no** se detectan solo con `enable_langchain_instrumentation()`; usa el callback handler. Para cualquier otra llamada remota, defínelo tú:

```python
with trace_step_context("ask billing", step_type="agent", attributes={"memtrace.peer_agent": "billing"}):
    ...
```

## Árboles de pasos personalizados (pasos detallados que no son LLM) {#custom-step-trees-fine-grained-non-llm-steps}

`step_type` no se limita a los seis valores incluidos: sirve cualquier cadena. Esto te permite trazar pasos que no son llamadas a un LLM (una comprobación con regex, un clasificador basado en reglas, una librería de validación) como spans propios, anidados bajo el nodo que los ejecute. El anidamiento es automático: cualquier paso abierto dentro de un bloque `trace_step`/`trace_step_context` se convierte en su hijo.

Ejemplo: un nodo de guardrail de entrada de LangGraph formado por varias comprobaciones no generativas, cada una visible en el dashboard como su propio span hijo. Usa `@trace_step` (no el gestor de contexto sin más) para que el argumento y el valor de retorno de cada comprobación se capturen como entrada/salida del span cuando la [captura de contenido](./configuration#privacy-and-content-capture) está activada:

```python
from memtrace import trace_step


@trace_step(name="guardrail.regex_pii", step_type="guardrail.regex_pii")
def check_regex_pii(user_message: str) -> bool:
    return bool(PII_REGEX.search(user_message))


@trace_step(name="guardrail.toxicity_rules", step_type="guardrail.toxicity_rules")
def check_toxicity_rules(user_message: str) -> bool:
    return toxicity_classifier.predict(user_message)


@trace_step(name="input_guardrail", step_type="chain")
def run_input_guardrail(user_message: str) -> bool:
    pii_found = check_regex_pii(user_message)
    is_toxic = check_toxicity_rules(user_message)
    return pii_found or is_toxic
```

Llama a `run_input_guardrail` desde *dentro* del paso que también invoca al agente (un `trace_step`/`trace_step_context` que envuelva el turno completo), no por separado; si no, el guardrail y los spans del agente acaban en dos traces distintas en lugar de una:

```python
with trace_step_context("conversation_turn", step_type="chain"):
    if run_input_guardrail(user_message):
        ...  # blocked
    else:
        agent.invoke(...)  # its spans nest under "conversation_turn" too
```

Nomenclatura recomendada: un espacio de nombres con puntos acotado al caso de uso (`guardrail.regex_pii`, `guardrail.toxicity_rules`), para que los pasos se agrupen visualmente y no colisionen con los valores incluidos de `StepType`. Sirve cualquier cadena, así que no necesitas declarar de antemano tipos de paso personalizados.

Hay una versión ejecutable de este ejemplo en `examples/scripts/03_langchain_agent_manual.py` en el repositorio.
