# Conversaciones

Envuelve cada turno de un chat en `session(...)` y el dashboard agrupará las traces en una sola conversación:

::: code-group

```python [Python]
import memtrace


def handle_message(conversation_id: str, text: str) -> str:
    with memtrace.session(conversation_id):
        return run_agent(text)
```

```ts [TypeScript]
import { session } from "@memtrace-ai/sdk";

async function handleMessage(conversationId: string, text: string) {
  return session(conversationId, () => runAgent(text));
}
```

:::

El id debe ser:

- **estable** entre los turnos de la misma conversación,
- **único** para cada conversación,
- **libre de datos personales**, porque aparece en las URL del dashboard.

Para LangChain, pasa en su lugar `thread_id`, `session_id` o `conversation_id` en el `metadata` del run. Sin id, cada turno es una trace aislada.

El id se almacena como `gen_ai.conversation.id`.
