---
id: T-20261211-sdk-python-hexagonal
status: done
phase: SDK (ADR-006, ADR-024, ADR-095)
review: human
files:
  - sdk/python/memtrace/
  - sdk/python/tests/
  - sdk/python/pyproject.toml
  - docs-site/library/
  - docs-site/platform/
  - examples/
  - weather_assistant/
  - rag_assistant/
  - dashboard/src/domain/eval-script.ts
  - dashboard/src/domain/mem-finding.ts
  - dashboard/src/ui/pages/DatasetsPage.vue
  - dashboard/tests/domain/eval-script.test.ts
  - dashboard/tests/ui/run-offline.test.ts
  - sdk/python/README.md
  - docs/adrs/sdk/adr-024-per-framework-integration-packages.md
  - docs/adrs/README.md
  - docs/roadmap.md
  - tasks/T-20261211-sdk-python-hexagonal.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: fb216af18ca1
sessions: c2da62b2-4b3f-4984-b869-4e1ba652e49c, 74cb7a9a-2530-4843-9ecd-cf0b71c256e7
accepted_by: Marta
accepted_on: 2026-12-12
---
# Python SDK: strict hexagonal architecture and SOLID

## Request
"No me gusta como está estructurado. No se sigue la arquitectura hexagonal de puertos y adaptadores. Veo demasiados ficheros sueltos, mal estructurados y sin CLEAN CODE (principios SOLID)". Then: "¿por qué ports en application? no me gusta".

## Context (verified by reading the code)
- `sdk/python/memtrace/` already has `domain/`, `application/`, `adapters/{inbound,outbound}` and `tests/test_architecture.py` (dependency rule).
- Problems: 14 loose modules in the package root (`config`, `dependency_container`, `diagnostics`, `eval`, `eval_judges`, `mem`, `pii`, `prompts`, `redteam`, `security`, `user_feedback`, `langchain`, `openai_agents`, `pydantic_ai`) mixing public facade, composition and logic (e.g. `redteam` imports `eval` and `config`; `prompts` imports the container); ports (`ports`, `eval_ports`, `prompt_ports`) live inside `application/` next to use cases; big classes (`prompt_registry` 404 lines, LangChain and OpenAI Agents callbacks, `tracing_service`).
- Public Python imports are used by `docs-site/`, `examples/`, `rag_assistant/`, `weather_assistant/` and by Python snippets generated in the dashboard (`eval-script.ts`, `mem-finding.ts`).
- Depends on the merged `T-20261211-sdk-security-hooks` (same files).

## Clarifications
- Q: Why does `judges.py` only have imports, and how should the public namespaces look? (one module each / no namespaces) | A: "¿no hay otra forma de hacerlo con los __init__.py sin mas? Sin tener que crear ficheros adicionales" | by: Marta
- Q: Each namespace becomes a folder with only `__init__.py` (no `api.py`, no `judges.py`); flat judges or keep `evaluation.judges`? | A: Mantener evaluation.judges (a subfolder with only `__init__.py`) | by: Marta
- Q: Public functions do work (HTTP calls, drafts, repeated URL checks). Move it? | A: Yes, to use cases and ports | by: Marta
- Q: Evaluators live in four places. Put them together? | A: One `evaluators/` package | by: Marta
- Q: What else does "super clean" include? (several allowed) | A: No private or duplicated imports; no loose files; architecture tests. Splitting the large modules was not chosen | by: Marta
- Q: (round 6) ¿Apruebas este árbol plano de `adapters/inbound/` para actualizar la tarea y empezar? | A: "me gusta!" | by: Marta
- Q: (round 6) ¿Limpiamos también el código por dentro o solo movemos? | A: Mover y limpiar | by: Marta

## Target shape
**Round 6** replaces the `adapters/inbound/` part of the older tree below. Every `__init__.py` only re-exports.
```
adapters/inbound/
├── asgi/           prompt_override.py
├── langchain/      auto.py, callback.py, mapping.py, prompt_middleware.py, security_middleware.py
├── openai_agents/  auto.py, callback.py, security_tools.py
├── pydantic_ai/    auto.py, mcp.py, normalization.py
├── shared/         auto_instrumentation.py
├── tracing/        decorators.py (trace, trace_step, trace_step_context), turns.py (turn),
│                   documents.py (document adapters, retrieved chunks), llm_calls.py (trace_llm_call)
├── evaluation/     experiment.py (run_experiment), judges/__init__.py
├── mem/            findings.py (findings), lessons.py (distill, save), prompt_fix.py (propose_fix)
├── prompts/        loading.py (get, aget), override.py (override), drafts.py (save_draft, propose_fix)
├── security/       leak_checks.py (secret_leak, pii_leak, system_prompt_leak), tool_policy.py (ToolPolicy),
│                   middlewares.py (LangChain and OpenAI Agents)
├── redteam/        attack_run.py (run_redteam), seed_dataset.py (publish_seed_dataset)
├── feedback/       votes.py (feedback, retract_feedback), trace_id.py (current_trace_id)
└── pii/            __init__.py
```
`from memtrace import prompts, mem, security, redteam, evaluation, pii` and the flat names in `memtrace` do not change.

Older tree (rounds 1-5):
```
memtrace/
├── __init__.py, _version.py, dependency_container.py
├── domain/                         (unchanged)
├── ports/{inbound,outbound}/       (+ outbound/drafts.py: PromptDrafts, outbound/datasets.py: DatasetPublisher)
├── application/
│   ├── settings.py
│   ├── tracing/     service.py, run_lifecycle.py, run_registry.py, span_normalization.py, context.py, diagnostics.py
│   ├── evaluation/  runner.py, dataset_sources.py, retrieval_capture.py, llm_json.py
│   ├── evaluators/  basic.py, judge.py, correctness.py, faithfulness.py, retrieval.py, security.py
│   ├── prompts/     handle.py, registry.py, overrides.py, usage.py, playground.py, fix.py (+ drafts)
│   ├── mem/         distill.py, sources.py
│   ├── redteam/     attacks.py, runner.py
│   └── security/    detectors.py, policy.py, recorder.py, runtime.py
└── adapters/
    ├── inbound/
    │   ├── asgi/ langchain/ manual/ openai_agents/ pydantic_ai/ shared/
    │   └── sdk/  evaluation/__init__.py, evaluation/judges/__init__.py, mem/__init__.py, pii/__init__.py,
    │             prompts/__init__.py, redteam/__init__.py, security/__init__.py, user_feedback/__init__.py
    └── outbound/  files/ http/ llm/ noop/ otel/ pii/
```
For the user of the SDK nothing public changes: `evaluation.judges.Correctness(...)`, `mem.findings()`,
`prompts.save_draft(...)`, `redteam.run_redteam(...)` keep their names and arguments.

## Decisions
- **Round 6 (supersedes every mention of `adapters/inbound/sdk/` and `manual/` below).** `adapters/inbound/` is flat like `adapters/outbound/`: one folder per framework or per topic the user calls, one clear job per file, `__init__.py` files only re-export. `user_feedback/` becomes `feedback/`, `manual/` becomes `tracing/`. Frameworks stay in `inbound` because they call the SDK. The convoluted code inside `inbound` is simplified too (e.g. the `trace` decorator, the repeated HTTP client setup), with the same behaviour and spans. The architecture tests move to the new paths: only the topic folders may import the container and outbound adapters, and a new test checks that no `__init__.py` in `inbound` defines functions or classes. Deep import paths under `adapters.inbound` may break.
- **Round 5 (cleanliness), supersedes the `__init__.py` + `api.py` layout below.** Public namespaces are one `__init__.py` each, holding the docstring, the re-exports and thin functions that pick an adapter and delegate. Logic moves to `application/` (red team run and seed publishing, prompt drafts and fix proposals, the evaluation item scope). New ports `PromptDrafts` (`HttpPromptClient`) and `DatasetPublisher` (HTTP). The repeated "no API URL" check lives only in the HTTP adapters.
- Evaluators (built-in, LLM judges, retrieval metrics, red team checks) live in `application/evaluators/`.
- No module imports another's private name; `_json_object` becomes public in `application/evaluation/llm_json.py`. Modules of 10-30 lines that belong together are merged; `outbound/noop.py`, `outbound/file_prompt_cache.py` and `inbound/auto_instrumentation.py` move into folders.
- **Ports in their own package** `memtrace/ports/{inbound,outbound}/`, same level as `domain/`, `application/`, `adapters/`. `ports/` imports only `domain/`; `application/` implements inbound and uses outbound; `adapters/` implement outbound and call inbound. Chosen over `domain/ports/` to keep the symmetry with `adapters/inbound|outbound`.
- **Composition root stays in `memtrace/dependency_container.py`** (Marta's decision, no `bootstrap/` package): the only place that wires adapters to ports, and the only module allowed in the root besides `__init__.py` and `_version.py`. It holds composition only. `config.py` (env settings, stdlib only, read by inbound and outbound adapters) became `application/settings.py` and `diagnostics.py` became `application/diagnostics.py`. Inbound adapters no longer import the container: they use the new inbound port `ports/inbound/tracing.py` (`Tracing` protocol, `get_tracing()`), and the container plugs the service in with `register_tracing`. Only the public packages import the container.
- **Public API: `from memtrace import prompts, mem, security, evaluation, redteam, pii`** (Marta chose this). **Second correction (Marta: "en la carpeta de memtrace veo demasiadas carpetas, solo deberían ser adapters, application, domain, ports"):** the public packages are driving adapters, so they live in `adapters/inbound/sdk/{prompts,mem,security,redteam,evaluation,pii,user_feedback}/` (each: `__init__.py` re-exports, `api.py` translates arguments and picks the default adapter; no business logic: built-in evaluators went to `application/evaluators.py`, the Presidio redactor to `adapters/outbound/pii/`, the local dataset reader to `adapters/outbound/files/`). `memtrace/__init__.py` exposes them as namespaces: `from memtrace import prompts, mem, security, redteam, evaluation, pii`, then `evaluation.run_experiment(...)`. So `from memtrace.evaluation import run_experiment` stops working (`from memtrace import evaluation` instead); no `sys.modules` aliasing, so type checkers and IDEs keep resolving everything. `eval` becomes `evaluation` (it shadows a Python builtin); `eval_judges` becomes `evaluation.judges`. **Framework integrations stay flat in `memtrace`** (`MemTraceCallbackHandler`, `enable_langchain_instrumentation`, `enable_openai_agents_instrumentation`, `enable_pydantic_ai_instrumentation` are already there; `prompt_middleware` and `MemTraceTracingProcessor` are added): a `langchain` namespace would clash with the real `langchain` package in the user's own file. `memtrace.langchain`, `memtrace.openai_agents` and `memtrace.pydantic_ai` disappear as import paths. **`user_feedback` keeps its function names flat** (`memtrace.feedback()`), so there is no `feedback` namespace to collide with it. `adapters/inbound/sdk/` is the only part of `adapters/inbound` allowed to import the container and outbound adapters (it picks the default adapter for the user). The package root keeps only `__init__.py`, `_version.py`, `dependency_container.py` and the four layers.
- **Ports are abstract base classes, not `Protocol`s (Marta: "necesito ver de forma explícita cómo cada clase implementa qué interfaz").** Every port becomes an `ABC` with `@abstractmethod`s, and every implementer inherits it explicitly: `SpanPort`/`SpanHandle` (`OtelSpanAdapter`, `OtelSpanHandle`, `NoopSpanPort`, `NoopSpanHandle`), `PromptSource` and `UsageSink` (`HttpPromptClient`), `PromptCache` (`FilePromptCache`), `DatasetSource` (`MemTraceDatasetSource`, `LocalFileDatasetSource`, `InMemoryDatasetSource`), `ResultsSink`/`IncrementalResultsSink` (`MemTraceResultsSink`), `LLMClient` (`AnthropicJudgeClient`), the inbound `Tracing` (`TracingService`), `SpanNormalizer` (`PydanticAiSpanNormalizer`) and the internal `HandleOwner` (`PromptRegistry`). Test fakes inherit too. `isinstance` checks on `DatasetSource` and `IncrementalResultsSink` stay, now nominal: a user's own source must subclass the port (documented in docs-site). **Exception, stays `Protocol`: `TaskFunction` and `Evaluator`**, because users write them as plain functions or lambdas (`def agent(*, item)`, `response_checks`) and an ABC would force a class on them; they are marked as callables, not as adapters. Guard: `test_architecture.py` checks that `ports/` contains no `Protocol` besides those two, and that every class implementing a port names it as a base.
- **Round 4: adapters left without a port (Marta, after reviewing `adapters/outbound/`).** Answered by Marta: (a) Mem: port `MemSource` (ABC, `findings`, `save_lesson`) with `HttpMemSource` and `InMemoryMemSource` (one interface for MemTrace and local, like `DatasetSource`); `MemSourceError` moves to the port module. (b) Feedback: port `FeedbackSink` (ABC, `post`, `delete`) with `HttpFeedbackSink` (class replacing `post_feedback`/`delete_feedback`) and `NoopFeedbackSink`; the `user_feedback` functions keep their public names. (c) `adapters/outbound/otel/` is regrouped by role into `tracing/` (span adapter, switchable provider, factory), `exporters/` (exporter factory, sanitizing exporter), `processors/` (session processor) and `sanitizing/` (attribute sanitizer); the classes already inherit OpenTelemetry's own ABCs. (d) PII (Marta: nobody uses the library yet, so no compatibility): port `Redactor` (ABC, `redact(value)`); `init_tracer(redact=...)` accepts only a `Redactor`, not a plain function, and the function paths (`FunctionRedactor`, wrapping) do not exist. The factory functions become classes: `pii.PresidioRedactor(language=..., entities=..., ...)` replaces `pii.presidio_redactor(...)`, and `pii.TextRedactor(transform)` (a `Redactor` that applies a `str -> str` function to every string in the data, keeping the structure) replaces `pii.text_hook(...)`; both inherit `Redactor`, and users write their own by subclassing it. Docs-site, examples and tests change from `redact=pii.presidio_redactor(...)` to `redact=pii.PresidioRedactor(...)`. (e) One shared `adapters/outbound/http/client.py` replaces the private `_client()` that three modules imported from `eval_api_client.py`, which is renamed `evaluation_api.py`. Update ADR-024 and docs-site (`docs-site/library/pii.md`, custom sources section).
- **Imports are broken on purpose, no compatibility shims** (Marta's decision). Docs, examples, assistants and dashboard-generated snippets are updated in this task. TypeScript is not touched (its subpaths already follow ADR-095).
- **SOLID pass, no behaviour change:** `prompt_registry` (404 lines) became `application/prompts/{handle,registry,overrides,usage,playground,fix}.py` with one collaborator per responsibility (`PlaygroundOverrides`, `SpanStamper`, `UsageReporter`; the handle depends on a small `HandleOwner` protocol, not on the registry). Concrete classes left `ports/` (`InMemoryDatasetSource` to `application/dataset_sources.py`, `LocalFileDatasetSource` to `adapters/outbound/files/`). **Not split:** the LangChain and OpenAI Agents callbacks (~220 lines each) and `tracing_service` (227): each does one translation/use-case job and is under the limit; splitting them would be churn without a real responsibility to separate. Tell me if you want them split anyway.
- **One extra file touched** (`dashboard/src/ui/pages/DatasetsPage.vue`, one string that told users to call `memtrace.eval.run_experiment`); added to `files`.
- **Guard:** `test_architecture.py` also checks `ports/` (only `domain`), `dependency_container.py` (the only module outside `adapters/` that may import `adapters`), that `adapters/inbound` imports neither the container nor outbound adapters except under `adapters/inbound/sdk/`, and that the package root has no folder besides the four layers and no module besides `__init__.py`, `_version.py` and the container.
- Extends ADR-024 (update, no new ADR).
- Out of scope: new features, TypeScript SDK, wire format (OTLP attributes stay identical).

## Acceptance criteria
- [x] Package root has only `domain/`, `ports/`, `application/`, `adapters/`, `__init__.py`, `_version.py` and `dependency_container.py` | evidence: `ls sdk/python/memtrace` shows exactly those (+ `py.typed`); `test_package_root_has_only_the_four_layers_and_the_container` passes
- [x] All ports live in `memtrace/ports/`; `ports/` imports only `domain/` and holds contracts only | evidence: `pytest tests/test_architecture.py` 4 passed
- [x] Only `dependency_container.py` (and `adapters/inbound/sdk/`) wire adapters to ports | evidence: `test_only_the_container_and_the_sdk_namespaces_choose_adapters` and `test_layers_respect_dependency_rule` pass (inbound adapters outside `sdk/` may not import the container or outbound adapters)
- [x] Every port is an `ABC` and every adapter/service/fake that implements one inherits it explicitly (except `TaskFunction` and `Evaluator`, which stay callable `Protocol`s) | evidence: `test_ports_are_abstract_base_classes` and `test_adapters_name_the_port_they_implement` pass (the second fails if a class defines all abstract methods of a port without inheriting it); 14 production classes, the test fakes and the two `PydanticAIJudgeClient` of the assistants now inherit their port; `pytest -q` 376 passed, 6 skipped; `mypy memtrace` clean; spans on `main` and on the branch identical again; docs-site explains that custom sources, sinks and LLM clients subclass the port
- [x] No module over ~250 lines in `application/` and `adapters/` | evidence: `wc -l`: largest is `application/prompts/registry.py` 261 (was 404), then 229, 227, 220, 214
- [x] Behaviour unchanged: test suites pass | evidence: `pytest -q` 375 passed, 6 skipped with the repo venv (baseline 372 + 3 new architecture tests; the pyenv python lacks optional extras and skips more); `ruff check` and `ruff format --check` clean; `mypy memtrace` no issues in 115 files. The conformance scenarios run inside that suite (`tests/test_conformance.py`)
- [x] The SDK still emits the same spans | evidence: same script (session, user, `trace_step`, prompt `compile`, `ToolPolicy`, `run_experiment`) run on `main` and on this branch with an in-memory exporter: `diff` of span names and attributes is empty (3 spans each). Not run against the local kind stack
- [x] `docs-site/`, examples, `rag_assistant/`, `weather_assistant/` and dashboard snippets use the new imports | evidence: `git grep` for `from memtrace.<prompts|mem|security|redteam|evaluation|pii|langchain|openai_agents|pydantic_ai>` returns nothing outside ADRs and the CHANGELOG history; imports rewritten with an AST script (names qualified as `evaluation.run_experiment`); every `from memtrace... import` and every `evaluation.X` / `prompts.X` / `pii.X` use in 122 Python files (examples, assistants, tests) resolves; the generated eval script now emits `from memtrace import evaluation`; dashboard `vitest` 111 files / 1055 tests passed and `vue-tsc` clean
- [x] ADR-024 updated; `python3 scripts/check-md-links.py` OK | evidence: "OK: 142 Markdown files, no broken relative links"

- [x] Mem, feedback and PII go through ports (`MemSource`, `FeedbackSink`, `Redactor`), each with an HTTP/Presidio adapter and a local one (in-memory, no-op, function wrapper), all inheriting the port | evidence: `ports/outbound/{mem,feedback,redaction}.py` are ABCs; `HttpMemSource`/`InMemoryMemSource`, `HttpFeedbackSink`/`NoopFeedbackSink`, `PresidioRedactor`/`TextRedactor` inherit them (`test_adapters_name_the_port_they_implement` passes); `mem.findings/save(source=)` and `feedback/retract_feedback(sink=)` choose the adapter, tested locally in `test_mem_distill.py` and `test_user_feedback.py`; `init_tracer(redact=)` takes a `PiiRedactor`; `pytest -q` 378 passed, 6 skipped; `ruff check`, `ruff format --check` and `mypy memtrace` (125 files) clean; spans from the same script identical to `main`; docs-site (pii, configuration, data-protection, feedback, mem), README, example 03 and ADR-024 updated; `check-md-links.py` OK
- [x] `adapters/outbound/otel/` is split by role, no loose module shares a folder with unrelated roles, and `_client()` no longer crosses adapters | evidence: `adapters/outbound/otel/` holds only `tracing/`, `exporters/`, `processors/` and `sanitizing/`; `http/client.py` has the shared `http_client()`, used by `evaluation_api.py`, `feedback_sink.py` and the red-team API; `git grep "_client import"` finds no cross-adapter private import; tests moved to the new paths and pass

- [x] Each public namespace (and `evaluation.judges`) is a folder with only `__init__.py`; no `api.py` or `judges.py` remains, and the public names and arguments are the same | evidence: every file under `adapters/inbound/sdk/` is an `__init__.py` (`test_each_public_namespace_is_only_an_init_file` passes); each `__all__` was carried over from the previous `__init__.py`; the public-API tests pass without changing any public name
- [x] No public function talks to HTTP or holds business logic: red team, prompt drafts and seed publishing go through use cases and ports, and the URL check is written once | evidence: `application/redteam/runner.py` (`publish_seed`, `run_attacks`), `application/prompts/drafts.py`, `application/mem/lessons.py`, ports `PromptDrafts` and `DatasetPublisher`; `api_credentials()` in `http/client.py` is the only URL check for API adapters and every HTTP adapter builds its client with `http_client()`; `test_public_namespaces_do_not_speak_http_themselves` passes
- [x] Every evaluator is in `application/evaluators/`, with no duplicated code | evidence: `basic.py`, `judge.py`, `correctness.py`, `faithfulness.py`, `retrieval.py`, `security.py`; exact_match/contains share `_Comparison`, secret/PII checks share `_DetectorCheck`
- [x] No cross-module private import; the only modules directly in `application/`, `adapters/inbound/` and `adapters/outbound/` are `settings.py` and `__init__.py` files | evidence: `test_no_module_imports_a_private_name_from_another` and `test_layer_roots_have_no_loose_modules` pass
- [x] `test_architecture.py` enforces the three rules above | evidence: four new tests, 9 architecture tests in total, all pass
- [x] Tests, `ruff`, `mypy` pass and the spans are identical to `main` | evidence: `pytest -q` 382 passed, 6 skipped; `ruff check` and `ruff format --check` clean; `mypy memtrace` no issues in 130 files; span script diff against `main` empty; `check-md-links.py` OK
- [x] (round 6) `adapters/inbound/` matches the round 6 tree; `sdk/` and `manual/` are gone | evidence: `find memtrace/adapters/inbound -name '*.py'` shows the tree plus `mem/source.py` (see Assumptions)
- [x] (round 6) No `__init__.py` under `adapters/inbound/` defines functions or classes (architecture test; replaces the round 5 "only an init file" rule) | evidence: `test_inbound_init_files_only_re_export` passes
- [x] (round 6) Public names are unchanged; `pytest -q`, `ruff`, `mypy` pass and the spans are identical to `main` | evidence: HEAD before this round was already identical to `main`; `pytest -q` 382 passed, 6 skipped (same as before the change); `ruff check` clean; `mypy memtrace` no issues in 146 files; span script (turn, trace, trace_step, guardrail, retriever, LLM call, ToolPolicy, run_experiment) before and after: `diff` empty, 11 spans; `check-md-links.py` OK
- [x] (round 6) The `trace` decorator is split into small functions and no inbound module repeats the HTTP client setup | evidence: `tracing/decorators.py` has `_traced`, `_record_result`, `_record_guardrail`, `_record_retrieval`; one helper each: `mem/source.py:open_source`, `prompts/drafts.py:_open_drafts`, `redteam/seed_dataset.py:dataset_publisher`, `feedback/votes.py:_sink_or_api`

## Assumptions
- [x] Folder and module names are the ones in Target shape. | confirmed: Marta 2026-12-12
- [x] `PromptDrafts` and `DatasetPublisher` get only an HTTP adapter (no local one), and the public functions get no new argument to replace them. | confirmed: Marta 2026-12-12
- [x] Large modules (LangChain and OpenAI callbacks, tracing service, prompt registry, container) are not split. | confirmed: Marta 2026-12-12
- [x] Only `sdk/python` changes; `sdk/python/CHANGELOG.md`, the `api/` comments and the dashboard `RunVariability.vue` snippet stay as they are. | confirmed: Marta 2026-12-12
- [x] Deep imports shown in docs-site (`memtrace.adapters.outbound.llm.anthropic_client`, `...http.evaluation_api.MemTraceResultsSink`) keep their paths. | confirmed: Marta 2026-12-12
- [x] `Draft` moved to `domain/prompt.py`, and the vote rating rule to a new `domain/feedback.py`. | confirmed: Marta 2026-12-12
- [x] (round 6) One file not in the approved tree: `mem/source.py`, shared by `findings` and `save` to open and close the HTTP client. | confirmed: Marta 2026-12-12
- [x] (round 6) `trace()` lost its private `_legacy` argument; `trace_step` now builds on the same internal wrapper. | confirmed: Marta 2026-12-12
- [x] (round 6) Two tests that replaced `prompts.get` now replace it in `prompts.drafts`, where it is used. | confirmed: Marta 2026-12-12
- [x] `HttpMemSource` and `HttpPromptClient` accept no URL and take it from the settings, and both build their client with the shared `http_client()`, so a missing `httpx` now says "Talking to the MemTrace API requires: pip install 'memtrace-ai[eval]'". | confirmed: Marta 2026-12-12

## Next step
Round 6 built: person validates it (test plan in the hand-over message), `/confirm`, `/accept`, then merge to main. Earlier rounds, assumptions made without asking: the PII port is named `PiiRedactor` (not `Redactor`) because `domain/redaction.py` already has a `Redactor` for secrets; `mem.findings/save` and `feedback/retract_feedback` got a `source=`/`sink=` argument so the local adapters are usable; `HttpMemClient` is now `HttpMemSource` and its `save_lesson` returns `SavedLesson` (moved to `domain/lesson.py`); `docs/adrs/sdk/adr-021` still names `presidio_redactor` (outside `files`, left as history). Left out on purpose: `api/` code comments still say `memtrace.eval` (4 files, outside this task); `sdk/python/CHANGELOG.md` has no entry for this breaking change yet (not in `files`); UI hint snippets such as `RunVariability.vue` still show `run_experiment(` without the `evaluation.` prefix.

## History
- 2026-12-11: defined in worktree `.claude/worktrees/sdk-python-hexagonal`, branch `refactor/sdk-python-hexagonal`.
- 2026-12-11: back to definition after Marta's second correction (public packages out of the root, into `adapters/inbound/sdk/`); status left `in_progress`, waiting for a new approval.
- 2026-12-11: approved again; public namespaces moved to `adapters/inbound/sdk/`, root has only the four layers, consumers rewritten; two files added to `files` (`dashboard/tests/ui/run-offline.test.ts`, `sdk/python/README.md`).
- 2026-12-11: back to definition: ports become ABCs with explicit inheritance (Marta's request); waiting for approval.
- 2026-12-11: first round: approved; built in 6 commits (ports, inbound tracing port, settings/diagnostics, public packages, prompts split, architecture tests and docs); set to verification.

- 2026-12-11: back to definition (round 4): Marta found adapters without a port (eval_api_client, mem_client, feedback_client, otel, presidio_redactor) and answered four design questions; waiting for approval.
- 2026-12-11, Marta rejected: con el motivo «ampliar: puertos Mem, Feedback y Redactor, reorganizar otel».

- 2026-12-12, Marta rejected: sigo viendo cosas un poco sin sentido, por ejemplo vamos a fijarnos en /Users/marta/Proyectos/MemTrace/.claude/worktrees/sdk-python-hexagonal/sdk/python/memtrace/adapters/inbound/sdk/evaluation/judges.py ¿Por que tiene solo importaciones? Quiero un proyecto mucho mas limpio aunque implique breaking changes. por favor revisa todos los ficheros para que todo este super limpio

- 2026-12-12, Marta rejected: inbound desordenado: estructura plana (ronda 6), mover y limpiar
