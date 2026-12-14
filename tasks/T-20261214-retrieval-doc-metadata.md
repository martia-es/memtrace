---
id: T-20261214-retrieval-doc-metadata
status: done
phase: observability UI
depends_on: T-20261214-retrieval-doc-cards
review: human
files:
  - sdk/python/memtrace/domain/attributes.py
  - sdk/python/memtrace/adapters/inbound/tracing/documents.py
  - sdk/python/tests/
  - sdk/python/CHANGELOG.md
  - sdk/typescript/src/domain/attributes.ts
  - sdk/typescript/tests/
  - dashboard/src/domain/retrieved-docs.ts
  - dashboard/src/ui/components/DocumentCard.vue
  - dashboard/tests/
  - docs/adrs/evaluation/adr-044-eval-items-and-scores-tables-telemetry-from-traces.md
  - docs/ui-conventions.md
  - docs-site/library/evaluation.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 2028ab3fe3b2
sessions: 0197bf3e-0b9b-4671-8b24-fa8202b7e4fd
accepted_by: Marta
accepted_on: 2026-12-14
---
# Name, content and metadata of each retrieved document

## Request
"me gustaria ver mas info del doc, nombre, contenido, y metadata"

## Clarifications
- Q: The SDK only stores text, id, source and score; extend it to store the metadata? | A: "Sí, guardar metadata (Recomendado)": Python and TypeScript, only with content capture on | by: Marta
- Q: How does the card show the metadata? | A: "Metadata siempre visible (Recomendado)": name on top (title, name or source; else «Document N»), text, metadata as labels below | by: Marta

## Target shape
`memtrace.retriever.chunks`:
```
[{"text": "…", "id": "a1f9", "source": "faq_equipaje.pdf", "score": 0.82,
  "metadata": {"page": 3, "category": "equipaje"}}]
```
Card:
```
📄 faq_equipaje.pdf                               0.82
Texto del documento (3 líneas)…
Show more
[page: 3] [category: equipaje] [id: a1f9]
```

## Decisions
- New optional `metadata` field in each chunk, additive: old traces and old SDKs keep working (clarification 1). ADR-044 is extended, no new ADR.
- It is part of the chunks attribute, so the same content capture opt-in, redaction and truncation apply (clarification 1).

## Acceptance criteria
- [x] Python and TypeScript SDKs record the document metadata in the chunks | evidence: `pytest -q` 412 passed, TypeScript `npm test` 136 passed (new tests in both)
- [x] Without content capture no metadata is exported | evidence: it lives inside the chunks attribute; `test_record_retrieved_chunks_exports_the_text_only_when_content_capture_is_enabled` passes
- [x] The card shows name, content and metadata labels in Technical trace and Conversation | evidence: `npx vitest run` 1064 passed (document-card.test.ts); not seen in a browser
- [x] A trace without metadata looks right (name falls back to source or «Document N») | evidence: `npx vitest run` 1064 passed (document-card.test.ts, conversation-steps.test.ts)
- [x] SDK and dashboard checks pass (ruff, mypy, pytest, typecheck, tests, build) | evidence: all clean, links check OK

## Assumptions
- [x] `metadata` holds the document's metadata keys except `source` and `score` (and `id` when it is already the chunk id); for plain dicts, only what is under `metadata`. | confirmed: Marta 2026-12-14
- [x] Values that are not text, numbers or booleans are shown as compact JSON. | confirmed: Marta 2026-12-14
- [x] No limit on the number of metadata keys beyond the existing capture truncation. | confirmed: Marta 2026-12-14
- [x] A document with only an id is now titled «Document N», with `id` as a label (before, the id was shown as its source). | confirmed: Marta 2026-12-14

## Next step
Marta validates the branch, `/confirm`, `/accept`; then merge to main.

## History
