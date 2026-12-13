---
id: T-20261213-content-capture-default
status: done
phase: Observability (phase 1)
review: human
files:
  - sdk/python/
  - sdk/typescript/
  - sdk/conformance/
  - weather_assistant/app/guardrails/input.py
  - weather_assistant/tests/
  - rag_assistant/app/guardrails/
  - rag_assistant/tests/
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - api/src/domain/transcript.ts
  - api/src/adapters/outbound/clickhouse/clickhouse-trace-repository.ts
  - api/tests/
  - docs-site/
  - docs/adrs/storage/adr-084-data-protection-retention-masking-audit-and-export.md
  - docs/adrs/sdk/adr-095-multi-language-sdk-contract.md
  - docs/adrs/README.md
approved_by: Marta
approved_on: 2026-12-13
fingerprint: e99b1cf16e53
sessions: a349e3e5-23bf-4acb-873c-eaddbade32af
accepted_by: Marta
accepted_on: 2026-12-13
---
# Message content always arrives

## Request
"No quiero que exista posibilidad de que esto pueda pasar. Quiero que todo llegue siempre" (screenshot
of a conversation showing "The agent did not capture message content").

## Clarifications
- Q: What does "que todo llegue siempre" mean? | A: Captura activada por defecto (tests stop sending traces and the SDK stores content unless MEMTRACE_CAPTURE_CONTENT=false) | by: Marta
- Q: When a guardrail blocks a message, should its text arrive too? | A: Sí, enmascarado | by: Marta
- Q: Delete the empty traces the tests left in the local cluster? | A: Sí, borrarlas | by: Marta

## Target shape
- Cause: the assistants' tests run with the real `.env`, the SDK initialises itself on the first span
  and sends stub-agent traces (no LLM, no text) to the real experiment.
- SDKs (Python and TypeScript): with no variable set, content is captured. `MEMTRACE_CAPTURE_CONTENT=false`
  still turns it off. Redaction and truncation do not change.
- Weather and RAG assistants: a blocked message shows in the conversation as
  `Mi correo es [EMAIL]` plus the guardrail's reply. The raw value is never stored.
- `pytest` in either assistant sends nothing to MemTrace.
- Local cluster: `weather-assistant` traces with no content and no LLM span are deleted; the exact
  count is shown before deleting.

## Decisions
- Default flips to true in both SDKs; marked as breaking in both changelogs (clarification 1).
- Recorded by extending ADR-084 and ADR-095, no new ADR.
- Masking of blocked messages lives in the example assistants' guardrail (clarification 2). They record
  it in a `blocked_message` span with `memtrace.step_type = guardrail.message`.
- Found while building: the conversation transcript only reads model-call spans, so that message would
  still not show. The transcript query also reads `guardrail.message` spans (the `message` field of
  `memtrace.input`, and `memtrace.output` as the reply).

## Acceptance criteria
- [x] With no `MEMTRACE_CAPTURE_CONTENT`, both SDKs record input and output (unit and conformance tests) | evidence: Python pytest 373 passed; TypeScript 135 passed (llm-call-with-content has no env now)
- [x] With `MEMTRACE_CAPTURE_CONTENT=false`, neither records it (tests) | evidence: same runs, llm-call-no-content sets false
- [x] A message blocked for personal data appears masked in the dashboard, with the reply | evidence: stored span reads `Mi correo es [EMAIL]` plus the reply; Marta ran `/accept` after being asked to check it on screen
- [x] Running both assistants' tests adds no trace to ClickHouse (count before and after) | evidence: with the real `.env` loaded, 1036 traces before and 1036 after
- [x] Docs, changelogs and dashboard empty-state text say capture is on by default | evidence: commit 188e96c; dashboard 1060 passed, check-md-links OK
- [x] The empty test traces are gone from the local cluster | evidence: 362 traces deleted, 0 left

## Assumptions
- [x] Tests are isolated with a `conftest.py` in each assistant that turns tracing off; tests that check spans use an in-memory exporter | confirmed: Marta 2026-12-13
- [x] No SDK version bump here; the change stays under "Unreleased" | confirmed: Marta 2026-12-13

## Next step
`api` and `dashboard` redeployed from this branch. A real blocked message (conversation
`e2e-blocked-1797155456`) is stored as `Mi correo es [EMAIL]` plus the reply, with no raw value. Marta checks
it in the dashboard, then `/confirm` and `/accept`; merge after that. API: typecheck, 1397 tests and 33
ClickHouse integration tests pass (their cleanup hook timed out at 10 s, so `it-*` test rows may remain). Note: `weather_assistant/tests/test_air_quality_mcp.py` has one test already failing on main.

## History
