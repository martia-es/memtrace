---
id: T-20261212-sdk-typescript-hexagonal
status: done
phase: SDK (ADR-095)
review: human
files:
  - sdk/typescript/src/
  - sdk/typescript/tests/
  - sdk/typescript/package.json
  - sdk/typescript/tsconfig.json
  - sdk/typescript/vitest.config.ts
  - sdk/typescript/README.md
  - docs-site/library/
  - docs/adrs/sdk/adr-095-multi-language-sdk-contract.md
  - tasks/T-20261212-sdk-typescript-hexagonal.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 437ede7feada
sessions: 21e87460-93c9-4fef-92c3-771d56a02634
accepted_by: Marta
accepted_on: 2026-12-12
---
# TypeScript SDK: the same hexagonal refactor as the Python SDK

## Request
"Fijate que en una de las tareas de hoy hicimos un refactor del sdk en python, quiero que apliquemos lo mismo en el sdk typescript"

The Python refactor is `tasks/T-20261211-sdk-python-hexagonal.md` (done, accepted 2026-12-12).

## Clarifications
- Q: ¿Aplico al SDK de TypeScript el mismo árbol completo? | A: Árbol completo (Recommended) | by: Marta
- Q: ¿Qué pasa con lo que importa quien usa el SDK? | A: Igual que Python (Recommended) | by: Marta
- Q: ¿`redact` solo acepta un objeto Redactor, como en Python? | A: Sí, clases (Recommended) | by: Marta
- Q: ¿Cómo se declaran los puertos? | A: interface + implements (Recommended) | by: Marta
- Q: ¿Cómo creamos el PresidioRedactor si un `new` no puede comprobar el servicio? | A: await create() (Recommended) | by: Marta

## Target shape
```
sdk/typescript/src/
├── index.ts                  public API (re-exports only)
├── dependencyContainer.ts    the only place that wires adapters to ports
├── domain/                   semconv, attributes, serialization, redaction, security, evaluation,
│                             prompt, lesson, feedback   (pure: no I/O, no OpenTelemetry)
├── ports/
│   ├── inbound/              tracing
│   └── outbound/             tracing, redaction, datasets, drafts, evaluation, feedback, mem, prompts
├── application/
│   ├── settings.ts
│   └── tracing/  evaluation/  evaluators/  prompts/  mem/  redteam/  security/
└── adapters/
    ├── inbound/              index.ts files only re-export
    │   └── tracing/ langchain/ openaiAgents/ evaluation/ (judges/) feedback/ mem/ pii/ prompts/
    │       redteam/ security/
    └── outbound/             files/ http/ llm/ noop/ otel/ pii/
```
Each port implementation says `implements <Port>`. `tests/architecture.test.ts` enforces the rules of
`sdk/python/tests/test_architecture.py`.

Imports for a user of the SDK (breaking):
```ts
// before
import { runExperiment, exactMatch, Correctness, presidioRedactor, textHook } from "@memtrace-ai/sdk";
initTracer({ redact: await presidioRedactor({ language: "es" }) });

// after
import { evaluation, pii } from "@memtrace-ai/sdk";
evaluation.runExperiment({ evaluators: [evaluation.exactMatch, new evaluation.judges.Correctness({ client })], ... });
initTracer({ redact: await pii.PresidioRedactor.create({ language: "es" }) });
initTracer({ redact: new pii.TextRedactor((text) => mask(text)) });   // a bare function no longer works
```
Unchanged: tracing functions, `session`, `user`, `feedback`, `retractFeedback`, `currentTraceId`, the
`prompts`, `mem`, `security` and `redteam` namespaces, and the subpaths `@memtrace-ai/sdk/langchain` and
`@memtrace-ai/sdk/openai-agents`.

## Decisions
- Full hexagonal mirror of Python, including ports for Mem (`MemSource`: HTTP, in-memory), feedback
  (`FeedbackSink`: HTTP, no-op), prompt drafts, dataset publishing and PII (`PiiRedactor`).
- Public imports change like in Python, with no compatibility aliases.
- `redact` takes only a `PiiRedactor`. `PresidioRedactor.create()` is async and fails at startup.
- Ports are `interface`s and every implementation names them with `implements`.
- Behaviour does not change: same spans, same HTTP calls; the conformance scenarios stay as they are.
- ADR-095 is extended (no new ADR).
- Out of scope: new features, the Python SDK, `sdk/conformance/`, version bump and npm publishing.

## Acceptance criteria
- [x] `src/` has only `domain/`, `ports/`, `application/`, `adapters/`, `index.ts` and `dependencyContainer.ts` | evidence: `tests/architecture.test.ts` asserts that exact list and passes
- [x] `tests/architecture.test.ts` checks the dependency rule, re-export-only `index.ts` in inbound, `implements` on every port implementation and no loose modules, and passes | evidence: `npm test` 21 files, 135 passed, 1 skipped (baseline 129 + 6 architecture tests)
- [x] No module in `application/` or `adapters/` is over ~250 lines | evidence: architecture test "over 250 lines" passes
- [x] `npm run typecheck`, `npm test`, `npm run build` and `tests/package-smoke.cjs` pass | evidence: typecheck clean; tests 135 passed; build emits `index`, `langchain`, `openai-agents`; smoke test run on the `npm pack` tarball installed in an empty folder: OK for the root and both subpaths
- [x] A script covering steps, prompts, tool policy and an experiment emits the same spans before and after | evidence: 10 spans (names, parents, attributes, status, events), `diff` empty. In-memory exporter, not run against the kind stack
- [x] docs-site and the README show the new imports; `python3 scripts/check-md-links.py` passes | evidence: `evaluation.md`, `pii.md`, `tracing.md` and the SDK README updated; "OK: 157 Markdown files, no broken relative links"

## Assumptions
- [x] Python-only helpers that TypeScript does not have today (`turn`, `trace_step_context`, `prompt_middleware`, pydantic_ai) are not added. | confirmed: Marta 2026-12-12
- [x] Judges and `AnthropicJudgeClient` are under `evaluation.judges`; dataset sources, `MemTraceResultsSink`, result classes and evaluation types under `evaluation`. | confirmed: Marta 2026-12-12
- [x] `pii` holds `PresidioRedactor`, `TextRedactor`, `PiiRedactor`, `DEFAULT_ENTITIES` and `maskRanges`; `RedactHook` disappears. | confirmed: Marta 2026-12-12
- [x] `sanitizeAttributes`, `llmAttributes`, `retrievedChunks`, `noteRetrieved`, `sc` and `REDACTED` stay flat in the root, because the integration subpaths use them. | confirmed: Marta 2026-12-12
- [x] TypeScript file and folder names are camelCase, as today. | confirmed: Marta 2026-12-12
- [x] `feedback`/`retractFeedback` accept `sink`, `mem.findings`/`save` accept `source`; `NoopFeedbackSink` and `FeedbackSink` are exported flat in the root. | confirmed: Marta 2026-12-12
- [x] A bare function passed as `redact` leaves tracing off (`initialization_error`, nothing exported), instead of masking or throwing. | confirmed: Marta 2026-12-12
- [x] Fixed a typecheck error already on `main`: `await import("langchain" as string)` in `tests/security-hooks.test.ts`. | confirmed: Marta 2026-12-12

## Next step
Built. Marta validates (test plan in the hand-over message), `/confirm`, `/accept`, then merge to main.
To run the tests locally, `npm ci` skipped a native package: `npm i --no-save @rolldown/binding-darwin-arm64@1.4.0`.

## History
- 2026-12-12: defined.
