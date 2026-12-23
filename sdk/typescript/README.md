# @memtrace-ai/sdk

MemTrace SDK for TypeScript / Node.js (18.19 or later in the 18.x series, or 20.6 and later). Same contract as the Python SDK ([ADR-095](../../docs/adrs/sdk/adr-095-multi-language-sdk-contract.md)):
both run the scenarios in [`../conformance`](../conformance).

**Status**: this version covers tracing (steps, sessions, LLM calls, content capture and masking, OTLP/HTTP export),
end-user feedback, the prompt registry, offline evaluation, client-side PII masking and the LangChain.js / OpenAI Agents integrations.
It also provides `mem` findings and lessons, local security checks and red-team evaluation. The security detectors use different local recognizers than Python and do not have identical coverage.

## Security and red team

```ts
import { evaluation, redteam, security } from "@memtrace-ai/sdk";

const policy = new security.ToolPolicy({ allowedTools: ["search"], mode: "enforce" });
const search = policy.guard("search", (args: { query: string }) => runSearch(args.query));
const result = await redteam.runRedteam({
  name: "candidate", upload: false, task: (item) => myAgent(item.input), toolPolicy: policy,
});
if (result instanceof evaluation.ExperimentResult) console.log(redteam.attackSuccessRate(result));
```

The default red-team evaluators check the attack category, common secret and personal-data formats, and tool calls when a policy is supplied. Pass `judgeClient` to evaluate semantic resistance with your own model. Add `extraItems` for attacks specific to your agent; `upload: true` publishes the dataset and results to the configured MemTrace experiment. Detection spans emitted by the agent during a red-team run are marked `security.context=redteam`.

`security.secretLeak` and `security.piiLeak` use bounded, local format checks. They differ from Python's detect-secrets and Presidio recognizers and can miss secrets or personal data; they are not a complete DLP solution. `systemPromptLeak` detects copied text and canary markers, not paraphrases. An attack success rate only covers the attacks and evaluators used; inspect task and evaluator errors alongside it.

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

`traceStep(fn, { name, stepType })` wraps a function so every call is a step; unless `MEMTRACE_CAPTURE_CONTENT=false` it records
the arguments and the result. Secrets are masked (`****`) before anything leaves the process.

`trace` uses the same wrapper for typed observations. Retrievers automatically record their returned documents; guardrails can provide a result extractor without capturing their inputs:

```ts
import { trace } from "@memtrace-ai/sdk";

const search = trace(findDocuments, { type: "retriever" });
const check = trace(containsPii, {
  type: "guardrail", result: (blocked) => ({ blocked, reason: "pii" }),
});
```

Arrays of strings and supported document objects are recognized. Register a converter once with `registerDocumentAdapter` for a custom document type. Unknown documents only contribute a count. Document content is captured only when enabled; the functions' own return values and errors are unchanged.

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
import { evaluation } from "@memtrace-ai/sdk";

const result = await evaluation.runExperiment({
  data: { datasetId: "ds-1", version: "2.1" },   // a MemTrace dataset (results upload to it), or a .json/.jsonl path, or plain rows
  task: (item) => myAgent(String(item.input)),
  evaluators: [evaluation.exactMatch, new evaluation.judges.Correctness({ client: myLlm }), evaluation.RecallAtK(5)],
  name: "v2",
});
console.log(result.datasetVersion, result.summary());
```

Pass `sink: null` to keep the result in memory. If `initTracer` ran, each item runs in its own `eval.item` trace, so the dashboard
shows its latency, tokens and cost. Retrieval metrics read `metadata.relevant_docs` and the chunks your retriever step reports with
`recordRetrievedChunks(docs)`.

**Judges bring their own model.** There is no automatically configured provider: `evaluation.judges.Correctness`, `evaluation.judges.Faithfulness` and `prompts.proposeFix` take any
`LLMClient`, an object with `complete({ system, prompt, model? })` that returns a string (or `{ text, model }` to report the model the
provider actually served). A judge's rubric fingerprint is identical to the Python SDK's.
An optional `evaluation.judges.AnthropicJudgeClient` is included; it reads `ANTHROPIC_API_KEY` or accepts `apiKey` explicitly.

## Anonymizing personal data

Secrets are always masked. Names and other personal data are masked only if you ask, as in the Python SDK. Presidio has no
JavaScript engine, so `pii.PresidioRedactor` asks a Presidio **analyzer service** (the same recognizers and spaCy models as Python) and
masks what it finds with `****` here:

```bash
docker run -p 5002:3000 mcr.microsoft.com/presidio-analyzer
```

```ts
import { initTracer, pii } from "@memtrace-ai/sdk";

initTracer({ redact: await pii.PresidioRedactor.create({ language: "es", url: "http://localhost:5002" }) });  // or PRESIDIO_ANALYZER_URL
```

Run the service next to the agent: the text of your spans is sent to it. It fails at startup if the service cannot be reached; if it stops
answering later, the content of the span is replaced by `[UNSERIALIZABLE]` and never exported unmasked. Options: `entities`,
`scoreThreshold`, `allowList` (same defaults as Python). `new pii.TextRedactor(fn)` turns any `string -> string` function into a redactor; `redact` takes only a `pii.PiiRedactor` (an object with `redact(value)`), not a bare function.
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

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for the changes of each version.

## Development

```bash
npm install
npm run typecheck
npm test        # unit tests + the shared conformance scenarios
npm run build
```
