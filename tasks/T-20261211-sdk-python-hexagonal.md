---
id: T-20261211-sdk-python-hexagonal
status: in_progress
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
  - dashboard/tests/domain/eval-script.test.ts
  - docs/adrs/sdk/adr-024-per-framework-integration-packages.md
  - docs/adrs/README.md
  - docs/roadmap.md
  - tasks/T-20261211-sdk-python-hexagonal.md
approved_by: Marta
approved_on: 2026-12-11
fingerprint: a6050c312d03
sessions: c2da62b2-4b3f-4984-b869-4e1ba652e49c
---
# Python SDK: strict hexagonal architecture and SOLID

## Request
"No me gusta como está estructurado. No se sigue la arquitectura hexagonal de puertos y adaptadores. Veo demasiados ficheros sueltos, mal estructurados y sin CLEAN CODE (principios SOLID)". Then: "¿por qué ports en application? no me gusta".

## Context (verified by reading the code)
- `sdk/python/memtrace/` already has `domain/`, `application/`, `adapters/{inbound,outbound}` and `tests/test_architecture.py` (dependency rule).
- Problems: 14 loose modules in the package root (`config`, `dependency_container`, `diagnostics`, `eval`, `eval_judges`, `mem`, `pii`, `prompts`, `redteam`, `security`, `user_feedback`, `langchain`, `openai_agents`, `pydantic_ai`) mixing public facade, composition and logic (e.g. `redteam` imports `eval` and `config`; `prompts` imports the container); ports (`ports`, `eval_ports`, `prompt_ports`) live inside `application/` next to use cases; big classes (`prompt_registry` 404 lines, LangChain and OpenAI Agents callbacks, `tracing_service`).
- Public Python imports are used by `docs-site/`, `examples/`, `rag_assistant/`, `weather_assistant/` and by Python snippets generated in the dashboard (`eval-script.ts`, `mem-finding.ts`).
- Depends on the merged `T-20261211-sdk-security-hooks` (same files).

## Decisions
- **Ports in their own package** `memtrace/ports/{inbound,outbound}/`, same level as `domain/`, `application/`, `adapters/`. `ports/` imports only `domain/`; `application/` implements inbound and uses outbound; `adapters/` implement outbound and call inbound. Chosen over `domain/ports/` to keep the symmetry with `adapters/inbound|outbound`.
- **Composition root stays in `memtrace/dependency_container.py`** (Marta's decision, no `bootstrap/` package): the only place that wires adapters to ports, and the only module allowed in the root besides `__init__.py` and `_version.py`. It holds composition only; `config.py` (env settings) and `diagnostics.py` move out of the root into the layer they belong to (decided while moving, reported in the hand-over). Only the public packages import the container.
- **Public API: `from memtrace import prompts, mem, security, evaluation, redteam, pii, feedback`** (Marta chose this). Each one is a thin package (`__init__.py` re-exports, no logic); integrations stay at `memtrace.langchain`, `memtrace.openai_agents`, `memtrace.pydantic_ai`. `eval` becomes `evaluation` (it shadows a Python builtin); `eval_judges` becomes `evaluation.judges`; `user_feedback` becomes `feedback`. The package root keeps only `__init__.py`, `_version.py`, `dependency_container.py`, the public packages and the four layers.
- **Imports are broken on purpose, no compatibility shims** (Marta's decision). Docs, examples, assistants and dashboard-generated snippets are updated in this task. TypeScript is not touched (its subpaths already follow ADR-095).
- **SOLID pass, no behaviour change:** one responsibility per module (split `prompt_registry`, the framework callbacks and `tracing_service`), depend on ports, not on concrete adapters; same conformance scenarios must keep passing as proof.
- **Guard:** `test_architecture.py` also checks `ports/` (only `domain`), `dependency_container.py` (the only module outside `adapters/` that may import `adapters`, besides the public packages), and that the root has no other loose modules.
- Extends ADR-024 (update, no new ADR).
- Out of scope: new features, TypeScript SDK, wire format (OTLP attributes stay identical).

## Acceptance criteria
- [ ] Package root has only `__init__.py`, `_version.py`, `dependency_container.py`, public packages and the layers | evidence: `ls sdk/python/memtrace` and a test in `test_architecture.py`
- [ ] All ports live in `memtrace/ports/`; `ports/` imports only `domain/` | evidence: `pytest tests/test_architecture.py`
- [ ] Only `dependency_container.py` wires adapters to ports | evidence: `pytest tests/test_architecture.py`
- [ ] No module over ~250 lines in `application/` and `adapters/` (excluding tests) | evidence: `wc -l` report
- [ ] Behaviour unchanged: conformance and test suites pass | evidence: `pytest -q`, `sdk/conformance` scenarios, `ruff check memtrace tests`, `mypy memtrace`
- [ ] A real agent still emits the same spans | evidence: run one example against the local stack and compare span attributes with `main`
- [ ] `docs-site/`, examples, `rag_assistant/`, `weather_assistant/` and dashboard snippets use the new imports | evidence: `git grep` for old imports returns nothing; `npm test` in `dashboard/`; examples import cleanly
- [ ] ADR-024 updated; `python3 scripts/check-md-links.py` OK

## Next step
Get approval (`/approve T-20261211-sdk-python-hexagonal`). Then, before moving files: run the Python tests to record the baseline (the previous task noted 1 `mypy` error in `switchable_provider.py` and `ruff format` findings that are not from this work), and move in small commits: ports, container and config, public packages, SOLID splits, consumers.

## History
- 2026-12-11: defined in worktree `.claude/worktrees/sdk-python-hexagonal`, branch `refactor/sdk-python-hexagonal`.
