# Changelog

## Unreleased

## 0.5.0 - 2026-12-24

### Added
- Agent evaluators `toolCalls`, `noToolLoops`, `noToolErrors`, `maxSteps`, `maxLatency` and `maxTokens`. Evaluators receive `trajectory` (the tool and LLM calls of each item).
- LLM judges `Criteria` (your own criterion, yes/no or 1-5), `Relevance`, `ContextPrecision`, and `OpenAIJudgeClient` for any OpenAI-compatible server.
- Evaluators that need no judge: `isJson`, `jsonSchema`, `regexMatch`, `numericClose` and `similarity` (embeddings, with `OpenAIEmbeddingClient` for any OpenAI-compatible server).
- Spans name the MCP server of tools loaded with `MultiServerMCPClient` and the other agent they call (`memtrace.peer_agent`): sub-agents, handoffs and `@a2a-js/sdk` messages.
- One-line security hooks: `securityMiddleware` for LangChain.js and `protectTools` for the OpenAI Agents SDK apply a tool policy and detectors. A blocked call answers the model with an error instead of throwing.
- Retrieved documents keep their name, content and metadata (only with content capture on), shown in the dashboard.
- Evaluation runs declare their kind (`quality` or `redteam`), so the dashboard can tell them apart.

### Changed (breaking)
- Message content (prompts, completions, arguments and results) is now captured by default. Set `MEMTRACE_CAPTURE_CONTENT=false` to record metadata only.
- The public names are grouped in the same namespaces as in Python. Evaluation functions are under `evaluation` (judges under `evaluation.judges`).
- `presidioRedactor(...)` is now `pii.PresidioRedactor.create(...)`, `textHook(fn)` is now `new pii.TextRedactor(fn)`, and `redact` only takes a `PiiRedactor`.

## 0.4.0 - 2026-12-11

### Added
- `trace` wraps a function as a typed observation. Retrievers record the returned documents; `registerDocumentAdapter` supports custom document types.
- `mem` findings and lessons, local security checks (`ToolPolicy` and detectors) and red team evaluation.
- `AnthropicJudgeClient`, an optional client for the LLM judges.

## 0.3.0 - 2026-12-11

### Added
- `tracingStatus()` reports the tracer lifecycle and export results without exposing exception text.

### Changed
- Steps use the active OpenTelemetry context, so they nest correctly under spans created by other instrumentations.

### Fixed
- The PII hook also applies to exception status messages before export.

## 0.2.0 - 2026-11-14

### Added
- `user(userId, fn)` attributes every span inside it to an end user (`enduser.id`), and the dashboard groups cost by user.
- `repeats` in `runExperiment` runs an experiment several times and groups the executions.

## 0.1.0 - 2026-10-12

First release on npm as `@memtrace-ai/sdk`: tracing with content capture and masking, OTLP/HTTP export, end-user feedback, the prompt registry, offline evaluation, client-side PII masking and the LangChain.js and OpenAI Agents SDK integrations.
