# Inicio rápido

Con un stack de MemTrace en marcha (consulta [Ejecútalo en local](/es/platform/getting-started)), envía traces a través de su gateway de ingesta con la API key de tu experimento (consulta [Autenticación](/es/library/authentication)). Las traces que llegan por cualquier otra vía no llevan experimento y nadie puede verlas.

::: code-group

```python [Python]
from memtrace import init_tracer, trace_step, trace_llm_call, shutdown

init_tracer(
    service_name="my-agent",
    protocol="http/protobuf",  # the default, shown for clarity
    endpoint="http://localhost:8080/api/v1/ingest",
    headers={"authorization": "Bearer mtk_..."},
)


@trace_step(name="search", step_type="tool")
def search(query: str) -> str:
    return f"results for {query}"


@trace_step(name="answer", step_type="llm")
def answer(prompt: str, context: str) -> str:
    reply = f"Based on: {context}"
    trace_llm_call(
        provider="openai",
        model="gpt-4o",
        input_tokens=180,
        output_tokens=52,
        input_messages=[{"role": "user", "content": prompt}],
        output_messages=[{"role": "assistant", "content": reply}],
    )
    return reply


@trace_step(name="run_agent", step_type="agent")
def run_agent(question: str) -> str:
    return answer(question, search(question))


run_agent("What is MemTrace?")
shutdown()  # flush pending spans before the process exits
```

```ts [TypeScript]
import { initTracer, traceStep, withStep, traceLlmCall, shutdown } from "@memtrace-ai/sdk";

initTracer({
  serviceName: "my-agent",
  endpoint: "http://localhost:8080/api/v1/ingest",
  headers: { authorization: "Bearer mtk_..." },
});

const search = traceStep(async (query: string) => `results for ${query}`, { name: "search", stepType: "tool" });

const answer = traceStep(async (prompt: string, context: string) => {
  const reply = `Based on: ${context}`;
  traceLlmCall("openai", "gpt-4o", {
    inputTokens: 180,
    outputTokens: 52,
    inputMessages: [{ role: "user", content: prompt }],
    outputMessages: [{ role: "assistant", content: reply }],
  });
  return reply;
}, { name: "answer", stepType: "llm" });

const runAgent = traceStep(async (question: string) => answer(question, await search(question)), { name: "run_agent", stepType: "agent" });

await runAgent("What is MemTrace?");
await shutdown(); // flush pending spans before the process exits
```

:::

Abre el dashboard: el run aparece como una sola trace, con los spans `tool` y `llm` anidados bajo el span `agent`.

::: tip Procesos de corta duración
Los spans se envían por lotes. En scripts y funciones serverless llama a `flush()` (mantiene el tracer) o `shutdown()` (lo cierra; usa `await` en TypeScript) antes de salir, o se pueden perder los últimos spans.
:::

::: tip ¿No usas la plataforma MemTrace?
Apunta `endpoint` a tu propio OpenTelemetry Collector, Jaeger, Tempo o cualquier otro backend OTLP y quita la cabecera `authorization`. Consulta [Usa tu propio backend](./bring-your-own-backend).
:::

Hay más agentes ejecutables en la carpeta `examples/` del repositorio.
