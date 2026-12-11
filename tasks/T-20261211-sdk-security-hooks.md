---
id: T-20261211-sdk-security-hooks
status: done
phase: SDK security (ADR-103, ADR-095)
review: human
files:
  - sdk/python/memtrace/
  - sdk/python/tests/
  - sdk/typescript/src/
  - sdk/typescript/tests/
  - sdk/conformance/
  - docs-site/
  - docs/roadmap.md
  - docs/backlog.md
  - docs/adrs/cybersecurity/adr-103-agent-security-red-team-and-runtime-detectors.md
  - docs/adrs/README.md
  - tasks/T-20261211-sdk-security-hooks.md
approved_by: Marta
approved_on: 2026-12-11
fingerprint: da4aa579f540
sessions: cd3d5d02-d96d-4ca7-a62b-174a2540b055
accepted_by: Marta
accepted_on: 2026-12-11
---
# SDK security: one-line activation in every framework, parity and docs

## Request
"Vamos a dejarlo todo funcionando bien: que funcione para ambos (Python y TypeScript), que se pueda activar sencillamente, que se documente bien."

## Context (verified by reading the code)
- Detectors (`secret_leak`, `pii_leak`, `system_prompt_leak`) and `ToolPolicy` already exist in Python (`sdk/python/memtrace/security.py`, `application/security/`) and TypeScript (`sdk/typescript/src/security.ts`, red team in `redteam.ts`).
- Today the developer calls them by hand in each tool and response. No framework hook exists (LangGraph / LangChain, OpenAI Agents).
- ADR-103, `docs/roadmap.md` and `docs/backlog.md` say the TypeScript parity is pending; the code says it is done. Docs are stale.
- `docs-site/library/security.md` existed but was Python-only (the first reading of this task missed it).

## Decisions
- **Changed from the proposal:** no global `security.instrument(...)`. Tools and models live in per-agent objects, so there is nothing global to patch without monkey-patching each framework. Instead, one explicit line per agent: Python `security.langchain_middleware(...)` / `security.openai_agents_tools(...)`; TypeScript `securityMiddleware(...)` (`@memtrace-ai/sdk/langchain`) / `protectTools(...)` (`@memtrace-ai/sdk/openai-agents`). Same intent ("activate with one call"), different name.
- A shared `RuntimeGuard` (Python `application/security/runtime.py`, TypeScript in `security.ts`) holds the decisions; the framework adapters only translate objects. Reuses the existing detectors and `ToolPolicy`; no new store and no new span format.
- A blocked call answers the model with an error message instead of raising, so the run continues. Detectors only report.
- OpenAI Agents: wrap `FunctionTool.invoke`/`on_invoke_tool` (works in every SDK version) instead of its newer tool guardrails.
- TypeScript LangChain middleware is a plain object (no `langchain` dependency). The real `createAgent` test is skipped when `langchain` is not installed; it is not in `package.json` (outside this task's files), so CI skips it until it is added as a devDependency.
- Conformance found a real divergence: TypeScript recorded `memtrace.step_type = tool` on `security.*` spans, Python the span name. TypeScript now follows Python (the reference, ADR-095). The API reads these spans by name, so nothing stored breaks.
- Extends ADR-103 (update, no new ADR).
- Out of scope (stay in backlog): latency benchmark in CI, optional injection-detector adapter, deploy gate (ADR-064), hooks for Pydantic AI.

## Acceptance criteria
- [x] Python: LangChain/LangGraph and OpenAI Agents hooks with tests | evidence: `pytest tests/test_security_hooks.py` 8 passed, real `create_agent` (langchain 1.4.10) and real `Runner.run` (openai-agents 0.27.0), sync and async
- [x] TypeScript: same for LangChain.js and OpenAI Agents JS, with tests | evidence: `vitest tests/security-hooks.test.ts` 9 passed, including a real `createAgent` (langchain 1.6.11, installed with `--no-save`) and a real `run()` of `@openai/agents`
- [x] Shared conformance scenarios for security pass in both SDKs | evidence: `sdk/conformance/security/{detectors,policy,span}.json`; Python `pytest -k security` 3 passed, TypeScript `conformance-security.test.ts` 3 passed
- [x] Activating takes one call; `enforce` blocks a forbidden tool in a real framework run | evidence: the tool never runs (`calls == []`), the model gets "Tool call blocked by security policy" and the run ends with "done", in all four framework tests
- [x] `docs-site/` security guide covers the one-line hooks with Python and TypeScript examples | evidence: `docs-site/library/security.md` (new section "Protect your agent in one line", TypeScript examples for detectors, policy and red team)
- [x] ADR-103, roadmap and backlog reflect the real state | evidence: ADR-103 status and "Update 2026-12-11", `docs/roadmap.md` and `docs/backlog.md` no longer say "TypeScript pending"
- [x] Linters and suites pass | evidence: Python `ruff check` clean, `pytest` 401 passed 1 skipped; TypeScript `typecheck` clean, `npm test` 130 passed, `npm run build` ok; `check-md-links.py` OK. Not mine: `mypy` reports 1 error in `switchable_provider.py` (newer opentelemetry in a fresh venv) and `ruff format --check` flags `manual/step.py` and `tests/test_prompt_adapters.py`; none of them is touched here

## Next step
Person validates (test plan in the hand-over message), then merge to main. Not done in this task: `docs/roadmap.md` still says Mem parity with TypeScript is pending, while `sdk/typescript/src/mem.ts` exists (separate check).

## History
- 2026-12-11: defined in worktree `.claude/worktrees/sdk-security-hooks`, branch `feat/sdk-security-hooks`.
- 2026-12-11: approved; built Python, TypeScript, conformance and docs; set to verification.
