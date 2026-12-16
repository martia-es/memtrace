---
id: T-20261216-conversations-last-output
status: done
phase: Dashboard UX
review: human
files:
  - api/src/domain/conversation.ts
  - api/src/application/ports/trace-repository.ts
  - api/src/application/trace-query-service.ts
  - api/src/adapters/outbound/clickhouse/clickhouse-trace-repository.ts
  - api/src/adapters/inbound/http/contract.ts
  - api/src/adapters/inbound/http/mappers.ts
  - api/test/
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/domain/merge.ts
  - dashboard/src/domain/conversation-story.ts
  - dashboard/test/
  - docs-site/platform/dashboard.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 59c48b74b460
sessions: aadb43ff-1d1e-4f75-bcb6-8ab88544d844
accepted_by: Marta
accepted_on: 2026-12-16
---
# Conversations: real "Last output" and First input fallback

## Request
"¿Por qué no se ven los first inputs? ¿Por qué los last outputs son tan raros? Esas no son las respuestas." Then: "Sí, arregla lo de last output y revisa con ClickHouse".

## Clarifications
- Q: Where does the real "Last output" come from? | A: Last assistant message (latest chat span with gen_ai.output.messages); new additive field `lastOutput` in the conversation list | by: Marta
- Q: What does "Last output" show when there is no real answer? | A: "–"; the status sentence stays in Last error / tooltip | by: Marta
- Q: Fall back to invoke_agent for First input when the chat span is empty? | A: Yes, fall back to invoke_agent | by: Marta
- Q: Example agents (RAG/e2e) that do not capture the user question? | A: Out of scope, noted in backlog | by: Marta

## Target shape
ClickHouse check (read-only, done): `rep-*` conversations have the question only on the `invoke_agent` span (chat spans are empty because the model call failed); RAG and `e2e-blocked` store no user message at all (only a tool-internal `memtrace.input`); `cliente-*` have both.

```
Last output column: before "Used get_weather to answer"  -> after "Hace 18 °C y está nublado."
No real answer (error / no content): "–"  (error text stays in Last error)
First input: chat span first; if empty, invoke_agent gen_ai.input.messages
```
API: `ConversationListItem` gains `lastOutput: string | null` (additive, no break). The dashboard reads it instead of `conversationStory(...)` for the neutral tone.

## Decisions
- Additive `lastOutput` field; contract not broken (clarification 1).
- The neutral story sentence is no longer shown in Last output (clarification 2); error/warn sentences stay in Last error.
- First input: first non-empty input among chat spans, then invoke_agent (clarification 3).
- Example agents untouched; backlog entry only (clarification 4).

## Acceptance criteria
- [x] Last output shows the last assistant message for `cliente-eva`, checked against the real ClickHouse and API | evidence: temporary integration run of `TraceQueryService.listConversations` on the cluster ClickHouse: `cliente-eva` -> "Tu pedido está enviado."
- [x] `rep-lesson-012` shows its First input | evidence: same run: "Dame la temperatura en Fahrenheit en Bar…" (the fix is skipping empty chat inputs, plus the invoke_agent fallback; the `rep-*` chat spans were empty only at the start)
- [x] Conversations with no real answer show "–" in Last output | evidence: same run: `lastOutput` null for `e2e-blocked` and RAG; dashboard test "shows the real answer as the last output..."
- [x] api and dashboard typecheck and tests pass; docs-site and backlog updated | evidence: api 1419 passed, dashboard 1093 passed, both typecheck clean; check-md-links OK; backlog M19

## Assumptions
- [x] Text is flattened and truncated like the title (same length constant), parsed with the existing `parseMessages` | confirmed: Marta 2026-12-16
- [x] The last output is the last message with role assistant of the latest chat span that has output | confirmed: Marta 2026-12-16

## Next step
Built. Person validates, `/confirm`, `/accept`, then merge `fix/conversations-last-output` to main. After merging, `make api` and `make dashboard` to see it.

## History
- 2026-12-16 definition written after reading the code and checking ClickHouse.
- 2026-12-16 built and verified against the cluster ClickHouse. Correction to the diagnosis: the rep-* chat spans were empty only at the start of each turn; the old query took the first (empty) one. RAG/e2e agents do not record the question (backlog M19).
