---
id: T-20261212-deps-and-changelog
status: done
phase: Maintenance (SDK and tooling)
depends_on: T-20261211-sdk-python-hexagonal
review: human
files:
  - sdk/python/CHANGELOG.md
  - sdk/python/uv.lock
  - sdk/python/pyproject.toml
  - uv.lock
  - pyproject.toml
  - analytics/mem/uv.lock
  - analytics/mem/pyproject.toml
  - analytics/model_pricing/uv.lock
  - analytics/model_pricing/pyproject.toml
  - rag_assistant/uv.lock
  - rag_assistant/pyproject.toml
  - weather_assistant/uv.lock
  - weather_assistant/pyproject.toml
  - spikes/mem/uv.lock
  - spikes/mem/pyproject.toml
  - docs-site/package.json
  - docs-site/package-lock.json
  - dashboard/package.json
  - dashboard/package-lock.json
  - weather_assistant/Dockerfile
  - weather_assistant/README.md
  - rag_assistant/Dockerfile
  - rag_assistant/README.md
  - tasks/T-20261212-deps-and-changelog.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 01ab07389446
sessions: 74cb7a9a-2530-4843-9ecd-cf0b71c256e7
accepted_by: Marta
accepted_on: 2026-12-12
---
# Fix dependency alerts and record the SDK breaking changes

## Request
After the hexagonal refactor, asked whether to add the changed imports to the SDK CHANGELOG and review the 186 dependency vulnerabilities GitHub reports (5 critical): "Hazlo".

## Clarifications
- Q: GitHub reports 186 dependency alerts (mostly medium or low, in `uv.lock` files and some in `docs-site` and `dashboard`). Which do I fix now? | A: Todas con parche | by: Marta
- Q: Under which title do I record the changed imports in the Python SDK CHANGELOG (latest version 0.4.0)? | A: Unreleased | by: Marta
- Q: Shall I prepare another task so both assistants use the SDK of the repo and the CI stops failing for that reason? | A: "Hazlo en esta misma tarea eso por favor" | by: Marta

## Target shape
```
weather_assistant/pyproject.toml, rag_assistant/pyproject.toml
  before:  "memtrace-ai[eval]==0.3.0"                      (from PyPI)
  after:   "memtrace-ai[eval]"
           [tool.uv.sources]
           memtrace-ai = { path = "../sdk/python", editable = true }
both Dockerfiles:  + COPY sdk/python ./sdk/python   (build context is already the repo root)
sdk/python/CHANGELOG.md
  ## Unreleased
  ### Changed (breaking)
  - from memtrace.evaluation import run_experiment  ->  from memtrace import evaluation
    (same for eval, eval_judges, langchain, openai_agents, pydantic_ai; pii redactor classes)
uv.lock / package-lock.json: patched versions; no source code changes
```

## Decisions
- Fix every open alert that has a patched version, in every lockfile listed by Dependabot.
- A version constraint in `pyproject.toml` / `package.json` changes only if the patched version cannot be resolved without it. An upgrade that breaks tests is left out and reported.
- No version bump and nothing is published to PyPI.
- Separate branch `chore/deps-changelog`; no merge to `main` until validated.
- `weather_assistant` and `rag_assistant` install the SDK from `sdk/python` instead of PyPI, so they always match the repo. The other two Python SDK CI failures (mypy, Python 3.9 runner) stay out.

## Acceptance criteria
- [x] The CHANGELOG has an Unreleased entry with every public import that changed | evidence: table built from the public modules at `120332b` (before the refactor)
- [x] Every open alert with a patched version is resolved in its lockfile, or listed with the reason it stays | evidence: script comparing the 186 alert ranges with the new lockfiles: 38 resolved, 148 stay only in the branches for old Python (`< 3.10` in sdk/python, `< 3.11` in root, analytics/mem, spikes/mem, weather_assistant), where the patched versions do not install; removing them means raising the minimum Python
- [x] Tests and builds of the touched areas pass (sdk/python, docs-site, dashboard, assistants and analytics that have tests) | evidence: sdk 411 passed 1 skipped (py3.13, new lock); dashboard 1055 passed and build ok; docs-site build ok (same `TypeError` message as before the change); analytics/mem 30 passed; weather 111 and rag 117 passed against the repo SDK. Against their pinned `memtrace-ai==0.3.0` from PyPI both fail `tests/test_evals.py`, already so on `main` since the refactor
- [x] Both assistants install the repo SDK: `uv sync --all-groups --frozen && uv run pytest -q` passes in each, and both Docker images build and import the app | evidence: weather 111 passed, rag 117 passed with a clean environment; `docker build` (podman 5.6.0) of both ok and `import app.main; from memtrace import evaluation` prints IMPORT_OK in each container. The CI run itself is checked after merging

## Assumptions
- [x] `docs-site` forces `vite ^6.4.4` (vitepress asks for 5) and `dashboard` forces `glob ^14.0.6` and `minimatch ^11.0.8` through `overrides`. | confirmed: Marta 2026-12-12
- [x] `sdk/python/pyproject.toml`: the `pydantic-ai` extra is limited to Python 3.10+ (as `dev` already was), otherwise the lockfile cannot be resolved. | confirmed: Marta 2026-12-12
- [x] `sdk/python/uv.lock` was stale (package version 0.1.0) and was refreshed whole, not package by package. | confirmed: Marta 2026-12-12

## Next step
Person validates, `/confirm`, `/accept`; then merge to main. Open, outside this task: Python SDK CI fails on `main` (mypy in `switchable_provider.py`, no Python 3.9 on the runner).

## History
- 2026-12-12: defined.

- 2026-12-12, Marta rejected: ampliar: los asistentes usan el SDK del repo
