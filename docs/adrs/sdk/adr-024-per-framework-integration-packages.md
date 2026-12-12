# ADR-024: Per-Framework Integration Packages Under a Public `memtrace.<framework>` Namespace

* **Status**: Accepted
* **Date**: 2026-09-29
* **Deciders**: MemTrace Core Team

## Context and Problem Statement

ADR-006 commits the SDK to being agnostic to the agent framework (LangChain, LangGraph, Pydantic AI, AutoGen, and others to come). Until now, each framework's integration lived as a flat pair of files under `adapters/inbound/` (`langchain.py` for the manual callback handler, `langchain_auto.py` for OTel auto-instrumentation; `pydantic_ai.py` for its own auto-instrumentation). Two problems surfaced when reviewing the SDK's structure:

1. **Naming did not scale.** `langchain.py` said nothing about *how* it integrates (manual callback vs. OTel auto-instrumentation); the distinction only existed in the filename suffix `_auto`. Adding AutoGen or CrewAI would mean inventing a new one-off filename convention each time.
2. **Import origin was not obvious.** All symbols were re-exported flat from `memtrace/__init__.py`, so `from memtrace import MemTraceCallbackHandler` gave no hint that it was LangChain-specific, and there was no shorter alternative to the internal hexagonal path (`memtrace.adapters.inbound.langchain`), which leaks implementation detail (`adapters.inbound`) into what should be public API.

## Decision Outcome

1. **One package per framework under `adapters/inbound/`**, with predictable submodule names instead of ad hoc filenames:
   ```
   adapters/inbound/langchain/{callback.py, auto.py}
   adapters/inbound/pydantic_ai/auto.py
   ```
   `callback.py` holds the manual integration (a callback handler or SDK hook the user attaches by hand); `auto.py` holds instrumentation that patches the framework globally via OpenTelemetry. Every future framework adapter follows this same pattern, so its shape is predictable without reading the code first.

2. **A public re-export module per framework at the top level**: `memtrace/langchain.py`, `memtrace/pydantic_ai.py`. These are the blessed import path for users:
   ```python
   from memtrace.langchain import MemTraceCallbackHandler, enable_langchain_instrumentation
   from memtrace.pydantic_ai import enable_pydantic_ai_instrumentation
   ```
   This keeps the internal hexagonal layout (`adapters/inbound/...`) out of the public surface, mirroring how `memtrace/pii.py` already exposes an optional feature as its own top-level module.

3. **`memtrace/__init__.py` keeps re-exporting the most common names** (`MemTraceCallbackHandler`, `enable_langchain_instrumentation`, `enable_pydantic_ai_instrumentation`) for backward compatibility and quick scripts, now sourced from the new public modules rather than the internal adapter paths.

4. **The framework-agnostic manual API gets the same one-file-per-concern treatment**: `adapters/inbound/decorators.py` (which mixed the `@trace_step` decorator, the `trace_step_context` context manager, and `trace_llm_call`) becomes `adapters/inbound/manual/{step.py, llm.py}`. Unlike the per-framework packages, this one has no dedicated `memtrace.<x>` public module — `trace_step`, `trace_step_context` and `trace_llm_call` are core primitives (like `init_tracer` or `session`), so they stay re-exported directly from `memtrace/__init__.py`.

## Consequences

* **Positive**: adding a new framework (AutoGen, CrewAI, LlamaIndex) means creating `adapters/inbound/<framework>/` with the same `callback.py` / `auto.py` shape and a matching `memtrace/<framework>.py`, no new naming decisions required. Import statements now state their own origin (`memtrace.langchain` vs `memtrace.pydantic_ai`).
* **Negative**: one more file per framework (the public re-export module); a purely cosmetic package-vs-module distinction to keep consistent going forward.
* **Compatibility**: `from memtrace import MemTraceCallbackHandler` (and the other top-level re-exports) keeps working unchanged.

## Update 2026-12-11: strict ports and adapters, nothing but the four layers in the package root

The Python SDK had `domain/`, `application/` and `adapters/`, but also 14 loose modules in the package root (public entry points, settings, composition) and its ports lived inside `application/`. The layout is now:

```
memtrace/
├── __init__.py, _version.py
├── dependency_container.py     # composition root: the only place that wires adapters to ports
├── domain/                     # values and rules; imports nothing else
├── ports/{inbound,outbound}/   # contracts only (Protocols); import only `domain`
├── application/                # use cases; implement inbound ports, use outbound ports
└── adapters/
    ├── inbound/                # decorators, LangChain, OpenAI Agents, Pydantic AI, ASGI middleware
    │   └── sdk/                # public namespaces: prompts, mem, security, redteam, evaluation, pii, user_feedback
    └── outbound/               # OTel, HTTP, disk, LLM clients, Presidio
```

* **Ports have their own package**, symmetric with `adapters/inbound|outbound`, instead of `domain/ports/` (which would mix entities with contracts) or `application/` (which mixed contracts with use cases). Inbound adapters no longer import the container: they call `ports.inbound.tracing.get_tracing()`, and the container plugs the real service in with `register_tracing`.
* **The public namespaces are driving adapters**, so they live in `adapters/inbound/<topic>/` (`prompts`, `mem`, `security`, `redteam`, `evaluation`, `pii`, `feedback`), not in the package root. `memtrace/__init__.py` exposes them: `from memtrace import prompts, mem, security, redteam, evaluation, pii`, then `evaluation.run_experiment(...)`. `memtrace.eval` became `evaluation` (it shadowed a Python builtin) and `eval_judges` became `evaluation.judges`. There is no `sys.modules` aliasing, so type checkers and IDEs resolve every name. Only those topic folders may import the container and outbound adapters (they pick the default adapter for the user).
* **`adapters/inbound/` is flat, like `adapters/outbound/`:** one folder per framework or per topic, one job per module, and every `__init__.py` only re-exports. The manual instrumentation lives in `tracing/` (formerly `manual/`). Frameworks stay inbound because they call the SDK, not the other way round.
* **Framework integrations are exported flat from `memtrace`** (`MemTraceCallbackHandler`, `enable_langchain_instrumentation`, `enable_pydantic_ai_instrumentation`, `enable_openai_agents_instrumentation`, `prompt_middleware`, `MemTraceTracingProcessor`), replacing the `memtrace.<framework>` modules of the original decision: a `langchain` namespace would clash with the real `langchain` package in the user's own file.
* **Ports are abstract base classes, not `Protocol`s**, so that each implementation names its interface explicitly (`class OtelSpanAdapter(SpanPort)`, `class HttpPromptClient(PromptSource, UsageSink)`). The exception is `TaskFunction` and `Evaluator`: users write them as plain functions or lambdas, which cannot inherit, so they stay callable protocols. Consequence for users: their own `DatasetSource`, `ResultsSink`, `IncrementalResultsSink` and `LLMClient` subclass the port (`evaluation.DatasetSource`, ...); `run_experiment` recognizes a dataset source or an incremental sink by its type.
* **Compatibility:** the old import paths (`memtrace.eval`, `memtrace.prompts` as a module path, `memtrace.langchain`, ...) were removed on purpose, with no shims. `from memtrace import ...` for the core names is unchanged, and `memtrace.prompts.get(...)` still works as an attribute.
* **Guard:** `tests/test_architecture.py` enforces the dependency rule per layer, that `ports/` holds only contracts (ABCs; `Protocol` only for the two callables), that every class defining all the abstract methods of a port inherits it, that the package root has nothing but the four layers, the container and `__init__.py`/`_version.py`, and that only the container and the adapters import concrete adapters, and that no `__init__.py` under `adapters/inbound/` defines functions or classes.
* **Every outbound adapter implements a port** (second pass, after review): Mem (`MemSource`: `HttpMemSource`, `InMemoryMemSource`), end-user feedback (`FeedbackSink`: `HttpFeedbackSink`, `NoopFeedbackSink`) and PII anonymization (`PiiRedactor`: `PresidioRedactor`, `TextRedactor`). One interface covers MemTrace and local use, as `DatasetSource` already did; `mem.findings/save` and `memtrace.feedback` take `source=`/`sink=` to choose. `init_tracer(redact=...)` takes only a `PiiRedactor`, no plain function (nobody consumed the library yet): `pii.presidio_redactor()` became `pii.PresidioRedactor()` and `pii.text_hook()` became `pii.TextRedactor()`. The HTTP adapters share one `http/client.py`, `eval_api_client.py` is now `evaluation_api.py`, and `adapters/outbound/otel/` is grouped by role (`tracing/`, `exporters/`, `processors/`, `sanitizing/`).
* **Cleanliness pass** (third round of review): each public namespace is a single `__init__.py` that only picks the default adapter and delegates (no `api.py`); red team runs, seed publishing and prompt fix proposals are use cases in `application/`, behind the new ports `PromptDrafts` and `DatasetPublisher`; every evaluator lives in `application/evaluators/`; `application/` is grouped by topic (`tracing/`, `evaluation/`, `evaluators/`, `prompts/`, `mem/`, `redteam/`, `security/`). `tests/test_architecture.py` also forbids loose modules in layer roots, private imports across modules and HTTP clients in the namespaces.
