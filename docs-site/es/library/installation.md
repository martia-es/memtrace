# Instalación

MemTrace tiene dos SDK que envían las mismas traces, con los mismos nombres de atributos, enmascarado y variables de entorno, así que un proyecto puede mezclar agentes escritos en ambos.

| | Python | TypeScript / Node.js |
|---|---|---|
| Paquete | `memtrace-ai` en PyPI (se importa como `memtrace`) | `@memtrace-ai/sdk` en npm |
| Requiere | Python 3.11 o posterior | Node.js 18.19+ (18.x), o 20.6+ |

::: code-group

```bash [Python]
pip install memtrace-ai
```

```bash [TypeScript]
npm install @memtrace-ai/sdk
```

:::

Las traces se envían por **OTLP/HTTP** de forma predeterminada, y ese exportador forma parte de la instalación base, así que no necesitas nada más para enviar a la plataforma MemTrace o a cualquier collector OTLP/HTTP. El antiguo extra `http` se sigue pudiendo instalar, pero ya no añade nada.

## Extras y paquetes opcionales {#extras-and-optional-packages}

En Python son extras; en TypeScript, los paquetes de los frameworks son peer dependencies opcionales que instalas tú.

### Python {#python}

| Extra | Instalación | Añade |
|---|---|---|
| `grpc` | `pip install "memtrace-ai[grpc]"` | Exportador OTLP/gRPC, solo para enviar a un collector que escuche únicamente en gRPC (consulta [Usa tu propio backend](./bring-your-own-backend)). La plataforma MemTrace no acepta gRPC |
| `langchain` | `pip install "memtrace-ai[langchain]"` | `MemTraceCallbackHandler`, [`prompt_middleware`](./prompts#frameworks-that-freeze-the-prompt) (LangChain 1.x `create_agent`, Python 3.10+) e instrumentación automática para LangChain / LangGraph |
| `pydantic-ai` | `pip install "memtrace-ai[pydantic-ai]"` | Instrumentación automática de Pydantic AI (o instala `pydantic-ai` por tu cuenta) |
| `openai-agents` | `pip install "memtrace-ai[openai-agents]"` | Instrumentación automática del [OpenAI Agents SDK](./integrations#openai-agents-sdk) |
| `pii` | `pip install "memtrace-ai[pii]"` | [Anonimización de datos personales](./pii) con Presidio (necesita además un modelo de spaCy) |
| `eval` | `pip install "memtrace-ai[eval]"` | [Evaluación offline](./evaluation) contra datasets de MemTrace y subida de resultados; también el cliente HTTP del [feedback de usuarios](./feedback) y del [registro de prompts](./prompts); también el `AnthropicJudgeClient` incluido para los [evaluadores LLM-as-judge](./evaluation#llm-as-judge-evaluators) |

### TypeScript {#typescript}

| Subruta | Instala el framework | Añade |
|---|---|---|
| `@memtrace-ai/sdk/langchain` | `npm install @langchain/core` | `MemTraceCallbackHandler` para LangChain.js y LangGraph.js |
| `@memtrace-ai/sdk/openai-agents` | `npm install @openai/agents` | `enableOpenAIAgentsInstrumentation` para el [OpenAI Agents SDK](./integrations#openai-agents-sdk) |

El feedback, el registro de prompts y la evaluación offline forman parte del paquete principal, sin nada más que instalar. El [enmascarado de datos personales](./pii) con Presidio necesita un servicio Presidio analyzer, porque Presidio no tiene motor en JavaScript.

El SDK de TypeScript exporta solo por OTLP/HTTP; no hay OTLP/gRPC, que de todos modos la plataforma MemTrace no acepta.
