# Usuarios

Envuelve cada petición en `user(...)` y el dashboard podrá mostrar cuánto cuesta cada usuario final, en la tarjeta **Where it goes** del Overview:

::: code-group

```python [Python]
import memtrace


def handle_message(user_id: str, conversation_id: str, text: str) -> str:
    with memtrace.user(user_id), memtrace.session(conversation_id):
        return run_agent(text)
```

```ts [TypeScript]
import { user, session } from "@memtrace-ai/sdk";

await user(userId, () => session(conversationId, () => runAgent(text)));
```

:::

Todos los spans abiertos dentro del bloque llevan el id, incluidos los de librerías autoinstrumentadas. Para LangChain y LangGraph, pasa en su lugar `user_id` en el `metadata` del run.

El id debe ser:

- **opaco**: un id interno o un hash, no un email, un nombre ni un número de teléfono,
- **estable** para la misma persona entre conversaciones.

El id se almacena como `enduser.id`, el atributo estándar de OpenTelemetry para el usuario final de una aplicación. Sin él, el desglose **User** de esa tarjeta queda vacío.
