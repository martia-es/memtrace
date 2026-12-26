# Library

The MemTrace library instruments your agent in Python (`memtrace-ai`) or TypeScript / Node.js (`@memtrace-ai/sdk`); every example in these pages has a tab per language and exports traces over OTLP, following the OpenTelemetry [GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/) (`gen_ai.*`).

Traces go out as standard OTLP, over HTTP by default. The SDK knows nothing about where they are stored, so your agent code doesn't change if the backend does: you can send them to the MemTrace platform, to your own OpenTelemetry Collector or to any other OTLP backend ([Bring your own backend](./bring-your-own-backend)).

- **Decorators** to trace functions and tools, sync or async.
- **`trace_llm_call`** to record model, tokens and messages on the current span.
- **Conversations**: group the turns of a chat into one conversation.
- **Integrations** for LangChain / LangGraph, Pydantic AI and the OpenAI Agents SDK.
- **Safe by default**: prompts and completions are not captured unless you enable it, and the SDK never raises into your code.

## Start

<div class="mt-cards">
  <a class="mt-card" href="./installation"><span class="mt-card-tag">Start</span><strong>Installation</strong><span>Install the Python or TypeScript SDK.</span></a>
  <a class="mt-card" href="./quickstart"><span class="mt-card-tag">Start</span><strong>Quickstart</strong><span>Your first trace in a few lines.</span></a>
  <a class="mt-card" href="./authentication"><span class="mt-card-tag">Start</span><strong>Authentication</strong><span>API keys for your agent.</span></a>
  <a class="mt-card" href="./troubleshooting"><span class="mt-card-tag">Start</span><strong>Troubleshooting</strong><span>Traces that do not show up.</span></a>
</div>

## Observe

<div class="mt-cards">
  <a class="mt-card" href="./tracing"><span class="mt-card-tag">Observe</span><strong>Tracing steps</strong><span>Decorators, LLM calls, MCP and agent calls.</span></a>
  <a class="mt-card" href="./conversations"><span class="mt-card-tag">Observe</span><strong>Conversations</strong><span>Group the turns of a chat.</span></a>
  <a class="mt-card" href="./users"><span class="mt-card-tag">Observe</span><strong>Users</strong><span>Know who each trace belongs to.</span></a>
  <a class="mt-card" href="./feedback"><span class="mt-card-tag">Observe</span><strong>User feedback</strong><span>Thumbs up and down.</span></a>
</div>

## Integrate

<div class="mt-cards">
  <a class="mt-card" href="./integrations"><span class="mt-card-tag">Integrate</span><strong>Integrations</strong><span>LangChain, LangGraph, Pydantic AI, OpenAI Agents SDK.</span></a>
  <a class="mt-card" href="./bring-your-own-backend"><span class="mt-card-tag">Integrate</span><strong>Bring your own backend</strong><span>Send traces to any OTLP backend.</span></a>
  <a class="mt-card" href="./configuration"><span class="mt-card-tag">Integrate</span><strong>Configuration</strong><span>Content capture, redaction and code version.</span></a>
</div>

## Evaluate and improve

<div class="mt-cards">
  <a class="mt-card" href="./evaluation"><span class="mt-card-tag">Evaluate and improve</span><strong>Offline evaluation</strong><span>Datasets, judges and noise.</span></a>
  <a class="mt-card" href="./prompts"><span class="mt-card-tag">Evaluate and improve</span><strong>Prompts</strong><span>Versioned prompts from the registry.</span></a>
  <a class="mt-card" href="./mem"><span class="mt-card-tag">Evaluate and improve</span><strong>Mem</strong><span>Rules learned from failures.</span></a>
</div>

## Protect

<div class="mt-cards">
  <a class="mt-card" href="./pii"><span class="mt-card-tag">Protect</span><strong>Personal data (PII)</strong><span>Anonymize before anything leaves.</span></a>
  <a class="mt-card" href="./security"><span class="mt-card-tag">Protect</span><strong>Agent security</strong><span>Detectors and red team.</span></a>
</div>
