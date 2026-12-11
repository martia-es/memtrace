# @memtrace-ai/sdk

MemTrace SDK for TypeScript / Node.js (18.19 or later in the 18.x series, or 20.6 and later). Same contract as the Python SDK ([ADR-095](../../docs/adrs/sdk/adr-095-multi-language-sdk-contract.md)):
both run the scenarios in [`../conformance`](../conformance).

**Status**: feature-complete with the Python SDK. This version covers tracing (steps, sessions, LLM calls, content capture and masking, OTLP/HTTP export),
end-user feedback, the prompt registry, offline evaluation, client-side PII masking and the LangChain.js / OpenAI Agents integrations.

```ts
import { initTracer, withStep, traceLlmCall, session, shutdown } from "@memtrace-ai/sdk";

initTracer({ serviceName: "my-agent" });          // MEMTRACE_* variables configure the rest

await session("conversation-42", () =>
  withStep("turn", "chain", async () => {
    await withStep("answer", "llm", async () => {
      traceLlmCall("anthropic", "claude-x", { inputTokens: 7, outputTokens: 3 });
    });
  }),
);

await shutdown();                                  // flushes what is pending
```

`traceStep(fn, { name, stepType })` wraps a function so every call is a step; with `MEMTRACE_CAPTURE_CONTENT=true` it records
the arguments and the result. Secrets are masked (`****`) before anything leaves the process.

`tracingStatus()` reports the lifecycle `state` (`not_initialized`, `disabled`, `active`, `initialization_error`, or `shutdown`), completed export batches (`exportSuccesses`, `exportFailures`), and an optional fixed `lastError` code without exception text. The last error remains until the next initialization; counters reset then and remain available after shutdown. Export success means the exporter accepted a batch, not that the backend stored it; before any export the status does not establish connectivity, and spans dropped before export are not counted. Use `await flush()` before inspecting short-lived processes.

## Feedback

```ts
import { currentTraceId, feedback, withStep } from "@memtrace-ai/sdk";

const traceId = await withStep("turn", "chain", async () => { /* answer */ return currentTraceId(); });
await feedback(traceId!, "up", { endUserId: "u-9" });   // needs MEMTRACE_API_URL (with the experiment id) and MEMTRACE_API_KEY
```

## Prompts

```ts
import { prompts } from "@memtrace-ai/sdk";

const weather = await prompts.get("weather-system");    // follows the tag named like MEMTRACE_ENVIRONMENT; fails at startup if it does not exist
const system = weather.compile({ city });               // per request: in memory, no network; stamps the version on the current step
```

A timer follows the tag (an unchanged tag costs an empty `304`), the last known version keeps serving if MemTrace is down, and
`MEMTRACE_PROMPT_CACHE_DIR` / `default` let an agent start while MemTrace is unreachable. Unlike Python, `prompts.get` is
`async` (there is no blocking network call in Node); `compile()` is synchronous in both.

To let MemTrace's playground try a version in the real agent (`MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`), mount
`prompts.promptOverrideMiddleware()` after your body parser (Express / Connect / Node `http`), or wrap the handling of a request in
`prompts.override(prompts.overrideTokenOf(headers), () => ...)`.

## Evaluation

```ts
import { runExperiment, exactMatch, Correctness, RecallAtK, MemTraceResultsSink } from "@memtrace-ai/sdk";

const result = await runExperiment({
  data: { datasetId: "ds-1", version: "2.1" },   // a MemTrace dataset (results upload to it), or a .json/.jsonl path, or plain rows
  task: (item) => myAgent(String(item.input)),
  evaluators: [exactMatch, new Correctness({ client: myLlm }), RecallAtK(5)],
  name: "v2",
});
console.log(result.datasetVersion, result.summary());
```

Pass `sink: null` to keep the result in memory. If `initTracer` ran, each item runs in its own `eval.item` trace, so the dashboard
shows its latency, tokens and cost. Retrieval metrics read `metadata.relevant_docs` and the chunks your retriever step reports with
`recordRetrievedChunks(docs)`.

**Judges bring their own model.** There is no default provider: `Correctness`, `Faithfulness` and `prompts.proposeFix` take any
`LLMClient`, an object with `complete({ system, prompt, model? })` that returns a string (or `{ text, model }` to report the model the
provider actually served). A judge's rubric fingerprint is identical to the Python SDK's.

## Anonymizing personal data

Secrets are always masked. Names and other personal data are masked only if you ask, as in the Python SDK. Presidio has no
JavaScript engine, so `presidioRedactor` asks a Presidio **analyzer service** (the same recognizers and spaCy models as Python) and
masks what it finds with `****` here:

```bash
docker run -p 5002:3000 mcr.microsoft.com/presidio-analyzer
```

```ts
import { initTracer, presidioRedactor } from "@memtrace-ai/sdk";

initTracer({ redact: await presidioRedactor({ language: "es", url: "http://localhost:5002" }) });  // or PRESIDIO_ANALYZER_URL
```

Run the service next to the agent: the text of your spans is sent to it. It fails at startup if the service cannot be reached; if it stops
answering later, the content of the span is replaced by `[UNSERIALIZABLE]` and never exported unmasked. Options: `entities`,
`scoreThreshold`, `allowList` (same defaults as Python). `textHook(fn)` turns any `string -> string` function into a hook.
Because the hook is asynchronous, `await flush()` before reading spans in tests.

The PII hook covers captured content and exception messages, including the span status. It does not cover span names or arbitrary custom attributes: use fixed span names and anonymize personal data before placing it in custom attributes. Resource attributes and span links can also contain application-provided data; do not put personal data there.

## OpenTelemetry context

MemTrace steps inherit the active OpenTelemetry span and make themselves active for instrumented operations inside the step, including across `await`. If the application has not registered a context manager, `initTracer` registers OpenTelemetry's Node async context manager; an existing manager is kept. The manager remains registered after `shutdown()` because other instrumentation may use it. Other providers still need their own exporter to send their spans.

## Integrations

Both are optional peer dependencies, imported from their own subpath so the core never loads them.

```ts
// LangChain.js and LangGraph.js (npm i @langchain/core)
import { MemTraceCallbackHandler } from "@memtrace-ai/sdk/langchain";
await graph.invoke(input, { callbacks: [new MemTraceCallbackHandler()], configurable: { thread_id: "conversation-42" } });
```

`thread_id` becomes the conversation id and every span of a graph is marked `memtrace.framework=langgraph`. Inside a `withStep`, the
spans hang from it. Unlike Python's auto-instrumentation, there is no global switch: pass the handler per run.

```ts
// OpenAI Agents SDK (npm i @openai/agents)
import { enableOpenAIAgentsInstrumentation } from "@memtrace-ai/sdk/openai-agents";
enableOpenAIAgentsInstrumentation();             // after initTracer; { keepOpenAIExport: false } to stop sending traces to OpenAI
```

The trace's `groupId` is the conversation id. Tokens are counted on model calls only, never on turns or tasks. If your own tests run under
`NODE_ENV=test`, call `setTracingDisabled(false)`: the Agents SDK turns its tracing off there.

## Development

```bash
npm install
npm run typecheck
npm test        # unit tests + the shared conformance scenarios
npm run build
```
