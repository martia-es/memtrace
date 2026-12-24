# Changelog

## Unreleased

## 0.5.0 - 2026-12-24

### Added
- Agent evaluators `ToolCalls`, `NoToolLoops`, `NoToolErrors`, `MaxSteps`, `MaxLatency` and `MaxTokens`. Evaluators may declare `trajectory` (the tool and LLM calls of each item).
- LLM judges `Criteria` (your own criterion, yes/no or 1-5), `Relevance`, `ContextPrecision`, and `OpenAIJudgeClient` for any OpenAI-compatible server.
- Evaluators that need no judge: `IsJson`, `JsonSchema`, `RegexMatch`, `NumericClose` and `Similarity` (embeddings, with `OpenAIEmbeddingClient` for any OpenAI-compatible server).
- Spans name the MCP server of LangChain / LangGraph tools (`langchain-mcp-adapters`) and the other agent they call (`memtrace.peer_agent`): sub-agents, handoffs and `a2a-sdk` messages.
- Retrieved chunks keep the document `metadata` (only with content capture on), shown in the dashboard.

### Changed (breaking)
- Message content (prompts, completions, arguments and results) is now captured by default. Set `MEMTRACE_CAPTURE_CONTENT=false` to record metadata only.
- Python 3.11 or later is required; 3.9 and 3.10 are no longer supported (patched dependencies need 3.11).
- The public modules are now namespaces of the package. Import them from `memtrace` and use the names through them (`evaluation.run_experiment(...)`). There are no compatibility aliases.

| Before | Now |
|---|---|
| `from memtrace.eval import run_experiment` | `from memtrace import evaluation` |
| `from memtrace.eval_judges import Correctness` | `from memtrace import evaluation`, then `evaluation.judges.Correctness` |
| `from memtrace.mem import ...` | `from memtrace import mem` |
| `from memtrace.prompts import ...` | `from memtrace import prompts` |
| `from memtrace.security import ...` | `from memtrace import security` |
| `from memtrace.redteam import ...` | `from memtrace import redteam` |
| `from memtrace.pii import ...` | `from memtrace import pii` |
| `from memtrace.langchain import ...` | `from memtrace import MemTraceCallbackHandler, enable_langchain_instrumentation, prompt_middleware` |
| `from memtrace.openai_agents import ...` | `from memtrace import MemTraceTracingProcessor, enable_openai_agents_instrumentation` |
| `from memtrace.pydantic_ai import ...` | `from memtrace import enable_pydantic_ai_instrumentation` |

- `init_tracer(redact=...)` takes a `pii.PiiRedactor`, not a function. `pii.presidio_redactor(...)` is now `pii.PresidioRedactor(...)` and `pii.text_hook(fn)` is now `pii.TextRedactor(fn)`; write your own by subclassing `pii.PiiRedactor`.
- Your own dataset sources, results sinks and LLM clients must subclass their base class (`evaluation.DatasetSource`, `evaluation.ResultsSink`, `evaluation.LLMClient`). Tasks and evaluators are still plain functions.

## 0.4.0 - 2026-12-11

### Added
- `trace` decorates sync and async functions with semantic spans. Guardrails report blocking outcomes without capturing their inputs; retrievers capture returned documents according to the content policy. `register_document_adapter` supports custom document types.
- `turn` groups a conversation turn and provides its trace ID.
- `memtrace.mem` (Mem phase 2.2): `mem.findings()` reads the recurring-failure findings of the agent's last discovery run; `mem.distill(finding, llm)` turns one into a short reviewable `Lesson` with **your** LLM; `mem.propose_fix(finding, name, llm)` applies it to a prompt as a draft (ADR-072 flow). The model sees the finding only, never a trace. `mem.save(lesson)` proposes the lesson in MemTrace (`proposed`, with the finding's metrics and example traces; `match` defaults to the tool where it breaks); a person reviews and approves it, and nothing reaches the agent yet.

## 0.3.0 - 2026-12-11

### Added
- `tracing_status()` reports tracer lifecycle and export-batch results without exposing exception text.

### Fixed
- Apply the configured PII hook to exception status messages before export.

## 0.2.0 - 2026-11-14

### Added
- `memtrace.user(user_id)` attributes every span inside it to an end user (`enduser.id`), also for spans of auto-instrumented libraries; LangChain `metadata["user_id"]` does the same. The dashboard groups cost by user in Overview › Breakdown. Use an opaque id, not an email.

### Changed
- **OTLP/HTTP is now the default transport.** `opentelemetry-exporter-otlp-proto-http` is part of the base install and `MEMTRACE_OTLP_PROTOCOL` defaults to `http/protobuf` (endpoint `http://localhost:4318`). OTLP/gRPC moves to the new `grpc` extra and is chosen with `protocol="grpc"` / `MEMTRACE_OTLP_PROTOCOL=grpc`; without the extra the SDK says which one to install. The `http` extra stays as an empty alias so existing installs keep working. **Migration**: if you relied on the gRPC default (`localhost:4317`), install `memtrace-ai[grpc]` and set the protocol explicitly.
- **Fewer extras.** `otel-langchain` and `langchain-agents` are merged into `langchain` (handler, `prompt_middleware` and auto-instrumentation; on Python 3.9, `wrapt<2`), and `eval-judges` into `eval` (adds `anthropic`). The old extra names no longer exist.
- **Masks are now `****`** everywhere. Secrets were masked as `[REDACTED]` and `presidio_redactor` replaced personal data with `<ENTITY_TYPE>` (`<PERSON>`, `<ES_NIF>`...); both now use the same fixed `****`, which also hides the length of the data. Code or dashboards that matched the old strings must be updated; `memtrace.domain.serialization.REDACTED` keeps pointing at the mask.

### Fixed
- The root run of a LangGraph graph is now marked `memtrace.framework=langgraph` (before, only its nodes were). A real `StateGraph` with a checkpointer is covered by tests.
- `enable_pydantic_ai_instrumentation()` and `enable_langchain_instrumentation()` now send their spans
  through the tracer configured by `init_tracer()`. Before, they used the process-global OpenTelemetry
  provider, which MemTrace never sets, so **no spans were exported**.
- Both auto-instrumentations now respect `MEMTRACE_CAPTURE_CONTENT` (prompts and completions were
  always recorded before).
- Spans created by auto-instrumented libraries inside `with session(...)` now carry that session id.

### Added
- **OpenAI Agents SDK** (`memtrace.openai_agents`, extra `openai-agents`): `enable_openai_agents_instrumentation()` registers a tracing processor that exports the SDK's agent, model, tool, handoff, guardrail and MCP spans with the usual attributes (`memtrace.framework=openai-agents`; the trace's `group_id` is the conversation id). Pass `keep_openai_export=False` to stop uploading traces to OpenAI.
- `prompts.propose_fix(name, cases, llm)` and `prompts.save_draft(...)` (ADR-072): ask **your** LLM (any object with `complete(system=, prompt=)`, like the judges' client) for a fix of a prompt from `FixCase`s and save it in MemTrace as a **draft** for a person to review, test and publish. A proposal that changes the prompt's `{{variables}}` or leaves it unchanged is refused (`FixProposalError`) and nothing is saved. Asking for a draft by number (`prompts.get(name, version=N)`, to evaluate it) logs a warning.
- Prompt playground in the real agent (ADR-071): `PromptOverrideMiddleware` (ASGI) and `prompts.override(token)` let MemTrace run another prompt version in this agent for a single request. Opt-in with `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`; a token MemTrace does not recognize, or MemTrace being down, serves the normal version. The span is marked `memtrace.playground=true`.
- `memtrace.langchain.prompt_middleware(handle, **variables)`: a registry prompt as the system prompt of a LangChain 1.x `create_agent`
  agent, resolved on every model call so the agent follows its tag without being rebuilt (sync and async; a variable can be a function
  of LangChain's `ModelRequest`). New `langchain-agents` extra. See ADR-068.
- Prompt registry: `memtrace.prompts.get(name, tag=... | version=..., default=...)` returns a handle that is compiled per request
  (`handle.compile(**variables)`, in memory, no network) and follows its tag in the background, so moving a tag in MemTrace reaches
  the agent without a restart. `compile()` writes `memtrace.prompt.name` / `memtrace.prompt.version` on the current span, the SDK
  reports the version in use per environment, and the last versions can be kept on disk (`MEMTRACE_PROMPT_CACHE_DIR`) to start
  while MemTrace is down. `prompts.aget()` for async code, `handle.as_callable()` for frameworks that take a function (Pydantic AI
  `instructions`). Needs the `eval` extra, `MEMTRACE_API_URL` and `MEMTRACE_API_KEY`. See ADR-067 and ADR-068.
- Every trace carries the commit of the running code as the resource attribute `vcs.repository.ref.revision` (and `memtrace.revision.dirty` when known). Read from `MEMTRACE_GIT_SHA`, `GIT_SHA`, CI/platform variables or `git`. See ADR-065.
- `MemTraceResultsSink` records the evaluated commit (and whether the working tree had uncommitted changes) on each run, so a deployment can require an evaluation of exactly the commit it ships. See ADR-064/065.
- End-user feedback: `memtrace.feedback(trace_id, "up" | "down", end_user_id=..., comment=...)` sends a 👍/👎 about an
  answer and links it to its trace, `memtrace.retract_feedback(...)` withdraws it, and `memtrace.current_trace_id()` gives the
  trace id to hand back to the UI with the answer. Needs the `eval` extra, `MEMTRACE_API_URL` and `MEMTRACE_API_KEY`. See ADR-062.
- MCP tool spans carry `memtrace.mcp_server`: `enable_pydantic_ai_instrumentation()` names the server (toolset `id`,
  else the name the server announces) on the tool span, so the assistant registry detects MCP servers and measures
  their calls and errors. Other frameworks set it with `trace_step(..., attributes={"memtrace.mcp_server": ...})`. See ADR-056.
- `eval-judges` extra and `memtrace.eval_judges` module: `Correctness` and `Faithfulness`,
  LLM-as-judge evaluators built on a new `LLMJudgeEvaluator` base class and `LLMClient` port
  (`application/eval_ports.py`), plus a default `AnthropicJudgeClient` adapter. Both drop into
  `run_experiment(evaluators=[...])` alongside `exact_match`/`contains`. See ADR-029.
- `pii` extra and `memtrace.pii` module: `presidio_redactor()` anonymizes personal data (names, emails,
  phones, cards, IBAN, DNI/NIE…) before export using Microsoft Presidio, and `text_hook()` turns any
  `str -> str` function into a `redact` hook. Optional: nothing is imported unless you use it.
- Redaction of everything that is exported, for every span whatever its origin (decorators, LangChain,
  Pydantic AI, any auto-instrumented library): secrets are masked by key name (`api_key`, `password`,
  `authorization`, …, extendable with `MEMTRACE_REDACT_KEYS`) and by shape (`sk-…`, JWTs, `Bearer …`, URL
  credentials, `password=…`), in attributes, exception messages and error statuses. An
  `init_tracer(redact=...)` hook handles what has no fixed shape (emails, names). It fails closed.
- Auto-instrumented spans (Pydantic AI, LangChain) now carry `memtrace.step_type`, derived from their
  GenAI attributes, so the dashboard classifies agents and tools instead of showing `unknown`.
- `enable_langchain_instrumentation()` survives `shutdown()` / `init_tracer()` (notebooks, tests): the
  instrumentor is bound to a process-wide switchable provider. Late spans are dropped quietly.
- Captured payloads are bounded (depth, items, string length) *before* serialization.
- `MEMTRACE_MAX_ACTIVE_RUNS` caps in-flight spans; a background reaper now expires orphaned spans even
  when no new spans arrive.
- `init_tracer()` logs a warning when called again with different arguments (it used to ignore them silently).
- `service=` argument on `trace_step`, `trace_step_context` and `trace_llm_call` to use an explicit tracer.
- `trace_llm_call` accepts `frequency_penalty` and `presence_penalty`.
- `pydantic-ai` extra, `py.typed` marker, package metadata, CI on Python 3.9-3.13.

### Changed
- **Breaking:** in `trace_llm_call`, everything after `provider` and `model` is keyword-only.
- All log messages, errors and docstrings are now in English.
