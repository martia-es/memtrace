---
id: T-20261216-conversations-blocked-messages
status: done
phase: Dashboard UX
depends_on: T-20261216-conversations-last-output
files:
  - api/src/adapters/outbound/clickhouse/clickhouse-trace-repository.ts
  - api/tests/
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: d441ba3704da
sessions: aadb43ff-1d1e-4f75-bcb6-8ab88544d844
accepted_by: Marta
accepted_on: 2026-12-16
---
# Conversations: show blocked messages in First input / Last output

## Request
"Pero si que hay mensajes en este primer mensaje que no muestra nada en las columnas" (about `e2e-blocked-1797155456`, whose detail view shows the user message "Mi correo es [EMAIL]" and the guardrail's reply).

## Clarifications
- Q: Should a message stopped by a guardrail appear in First input / Last output like in the conversation detail? | A: already in the request: the person expects the columns to show what the detail shows | by: Marta

## Target shape
A turn that never reached the model is written by the agent in a `guardrail.message` span (`memtrace.input` = `{"message": ..., "reply": ...}`, `memtrace.output` = the reply). The detail already reads it as a chat turn (`guardrailTurn`); the list query (`getConversationUsage`) only looked at `chat` and `invoke_agent` spans.

```
e2e-blocked-1797155456   First input: Mi correo es [EMAIL]
                         Last output: No proceso datos personales (correos, ...
```
No API contract change: same `title` and `lastOutput` fields, now also filled from `guardrail.message` spans. Order: first input = earliest of chat / invoke_agent / blocked; last output = latest of chat / blocked.

## Decisions
- Reuse `guardrailTurn` so the list and the detail read blocked turns the same way (clarification above).
- RAG conversations (`267de037…` and similar) stay "–": their only `memtrace.input` is the retriever object, not a user message (backlog M19).

## Acceptance criteria
- [x] `e2e-blocked-1797155456` shows its First input and Last output, checked against the real ClickHouse | evidence: temporary run of `listConversations` on the cluster: "Mi correo es [EMAIL]" / "No proceso datos personales…"; the other rows are unchanged
- [x] Conversations that mix chat and blocked turns keep the right first/last by time (test) | evidence: `api/tests/application/conversation-text.test.ts`, 4 tests
- [x] api typecheck and tests pass; docs-site mentions blocked messages | evidence: tsc clean, tests/application 477 passed; dashboard.md updated

## Assumptions
- [x] The first input of a conversation is the earliest message among chat, invoke_agent and blocked turns, and the last output the latest among chat and blocked turns | confirmed: Marta 2026-12-16

## Next step
Built. Person validates, `/confirm`, `/accept`, then merge `fix/conversations-blocked-messages` to main and `make api`.

## History
- 2026-12-16 definition written after the person showed that the detail view has messages the list did not.
