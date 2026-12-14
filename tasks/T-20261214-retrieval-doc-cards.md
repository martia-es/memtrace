---
id: T-20261214-retrieval-doc-cards
status: done
phase: observability UI
files:
  - dashboard/src/domain/retrieved-docs.ts
  - dashboard/src/domain/conversation-steps.ts
  - dashboard/src/ui/components/DocumentCard.vue
  - dashboard/src/ui/components/IoPanel.vue
  - dashboard/src/ui/components/SpanInspector.vue
  - dashboard/src/ui/components/ConversationSteps.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 760776da057e
sessions: 0197bf3e-0b9b-4671-8b24-fa8202b7e4fd
accepted_by: Marta
accepted_on: 2026-12-14
---
# One card per retrieved document

## Request
"cuando hay un retrieval me gustaria que cada item (doc) se vea como una fila diferente (mini card) donde se vea claramente que es un doc"

## Clarifications
- Q: Card design for each retrieved document? | A: "Card con cabecera (Recomendado)": document icon + «Document N» + source and score if present; text clamped to 3 lines with «Show more»; JSON stays in its tab | by: Marta
- Q: Where should the document cards appear? | A: "También en Conversation": Technical trace and Conversation use the same card | by: Marta

## Target shape
```
Output  [output]                              [Text|JSON]
┌──────────────────────────────────────────────────────┐
│ 📄 Document 1 · faq.md                          0.82 │
│ contenido relacionado con ¿Tenéis stock del…         │
│ Show more                                            │
└──────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────┐
│ 📄 Document 2                                        │
│ contenido relacionado con ¿Tenéis stock del…         │
└──────────────────────────────────────────────────────┘
```
Conversation tab, retrieval step: the same cards, keeping the score bar and the «Low match» pill.

## Decisions
- One `DocumentCard.vue` used by both views (clarification 2), built on `Card.vue`, `Button.vue`, `Pill.vue`.
- Source and score only when the trace has them (clarification 1).
- Dashboard only: no change to SDK, API or stored data. No ADR.

## Acceptance criteria
- [x] A retriever span whose output is a list of strings shows one card per item in Output | evidence: `npx vitest run` 1062 passed (retrieved-docs.test.ts, document-card.test.ts)
- [x] A retriever span with `memtrace.retriever.chunks` shows source and score in its cards | evidence: `npx vitest run` 1062 passed (retrieved-docs.test.ts, document-card.test.ts)
- [x] Text longer than 3 lines is clamped, and «Show more» shows it all | evidence: `npx vitest run` 1062 passed (document-card.test.ts, layout mocked, not seen in a browser)
- [x] The Conversation retrieval step uses the same card, with «Low match» kept | evidence: `npx vitest run` 1062 passed (same DocumentCard, existing conversation tests)
- [x] JSON view and non-retriever spans are unchanged | evidence: `npx vitest run` 1062 passed (retrieved-docs.test.ts, existing suite)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass | evidence: `npx vitest run` 1062 passed (typecheck clean, build ok)

## Assumptions
- [x] Documents are read from `memtrace.retriever.chunks`; without it, from an output that is a list (or `documents` list) of strings or objects with `text`/`content`/`page_content`. Any other shape keeps today's view. | confirmed: Marta 2026-12-14
- [x] A "doc-0: …" prefix inside a string is part of the text and is shown as it is. | confirmed: Marta 2026-12-14

- [x] «Show more» appears only when the text is really cut; Conversation goes from 4 to 3 lines. | confirmed: Marta 2026-12-14
- [x] Conversation also reads the documents from the output when there are no stored chunks. | confirmed: Marta 2026-12-14

## Next step
Marta checks it in the browser (`make dashboard` from the worktree), `/confirm`, `/accept`; then merge to main.

## History
