# Feedback de usuarios

Deja que las personas que usan tu agente digan si una respuesta fue buena. El voto se guarda en la **trace** que produjo la respuesta, junto a su latencia, su coste y las etiquetas de los revisores.

::: code-group

```python [Python]
import memtrace


def answer(message: str) -> dict:
    with memtrace.trace_step_context("conversation_turn", step_type="chain"):
        reply = run_agent(message)
        trace_id = memtrace.current_trace_id()  # return it to your UI with the answer
    return {"reply": reply, "trace_id": trace_id}


# when the person votes (from your server)
memtrace.feedback(trace_id, "down", end_user_id="user-42", comment="Wrong city")
```

```ts [TypeScript]
import { withStep, currentTraceId, feedback } from "@memtrace-ai/sdk";

async function answer(message: string) {
  return withStep("conversation_turn", "chain", async () => {
    const reply = await runAgent(message);
    const traceId = currentTraceId();   // return it to your UI with the answer
    return { reply, traceId };
  });
}

// when the person votes (from your server)
await feedback(traceId, "down", { endUserId: "user-42", comment: "Wrong city" });
```

:::

Necesita `pip install "memtrace-ai[eval]"` (nada adicional en TypeScript), `MEMTRACE_API_URL` (con el id del experimento, como en la [evaluación offline](./evaluation#send-them-to-memtrace-dataset-id)) y `MEMTRACE_API_KEY`. **Llámalo desde tu servidor**, nunca desde el navegador: la API key no debe llegar a tus usuarios.

## Funciones {#functions}

| Función | Qué hace |
|---|---|
| `memtrace.current_trace_id()` | Id de la trace del span en curso, para devolverlo con la respuesta. `None` cuando el tracing está desactivado |
| `memtrace.feedback(trace_id, rating, *, comment=None, span_id=None, end_user_id=None, external_message_id=None)` | Guarda el voto. `rating` es `"up"` / `1` o `"down"` / `-1`. Lanza `httpx.HTTPStatusError` si MemTrace lo rechaza |
| `memtrace.retract_feedback(trace_id, *, span_id=None, end_user_id=None)` | Retira el voto (idempotente) |

- **`end_user_id`**: un seudónimo que eliges tú, nunca un email ni un nombre. Volver a votar la misma respuesta sustituye el voto. Sin él, el voto es anónimo: uno por trace.
- **`span_id`**: valora un paso concreto en lugar de toda la respuesta.
- **`external_message_id`**: tu propio id de mensaje, guardado como metadato.
- Una respuesta regenerada es una trace nueva, así que tiene su propio voto.
- **`sink=`**: ambas funciones envían el voto a MemTrace de forma predeterminada. Pasa cualquier `FeedbackSink` (una subclase que implemente `post` y `delete`) para enviarlo a otro sitio, o `NoopFeedbackSink()` para descartarlo en tests.

## Dónde lo ves {#where-you-see-it}

- **Traces y Conversations**: una columna **User feedback**.
- **Panel de conversación**: una franja con los votos, los comentarios y si los usuarios coinciden con tus revisores.
- **Summary**: **User satisfaction** (% de votos positivos) y elementos de *Needs attention*.
- **Assistants → Talk**: si el agente devuelve su id de trace, el chat de MemTrace muestra los pulgares bajo cada respuesta. Consulta [Assistants](/es/platform/assistants).

El endpoint REST está en la [referencia de la API](/es/platform/api#user-feedback-adr-062).
