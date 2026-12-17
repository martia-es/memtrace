---
id: T-20261217-bulk-select-traces
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/ui/components/AddToDatasetModal.vue
  - dashboard/src/ui/components/AddToQueueModal.vue
  - dashboard/src/ui/components/TraceTable.vue
  - dashboard/src/ui/components/BulkSelectionBar.vue
  - dashboard/src/ui/components/ConversationTracePicker.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-17
fingerprint: af9fd0369b34
sessions: 0195b8d0-fce8-41d1-8b37-aca88ef0561b
accepted_by: Marta
accepted_on: 2026-12-17
---
# Bulk selection in Conversations/Traces to add to a dataset or annotation queue

## Request
"Me gustaría que cada item de la tabla pudiese seleccionarse para añadir de forma masiva a dataset o annotation queue" (screenshot: Conversations table).

## Clarifications
- Q: What is added when a conversation is selected? | A: "Se elige en un modal si todas las trazas o si solo alguna de ellas (y que pueda elegir)" | by: Marta
- Q: How is the expected output filled in bulk for datasets? | A: "Vacía + opción de usar la salida observada (Recommended)" | by: Marta
- Q: How is selection done and what is the limit? | A: "Checkbox por fila + 'seleccionar página' (Recommended)" (cap 100, the API's) | by: Marta
- Q: Does it apply to the flat Traces view too? | A: "Sí, en ambas vistas (Recommended)" | by: Marta

## Target shape
- Checkbox column at the left of the table (header checkbox = select loaded page), in both Conversations and Traces views. Clicking the row still opens the side panel.
- Bar when N>0 selected: `N selected · Add to dataset · Add to queue · Clear`. Max 100 (API limit); beyond that the checkboxes disable with a hint.
- Conversations: the modal first lists the traces of the selected conversations (all ticked, each can be unticked) and then the usual dataset/queue choice.
- Dataset: input copied as is, expected output empty unless "use observed output" is ticked; ONE major version per call; skipped traces (already promoted, no content) reported in a summary.
- Queue: `traceIds` to the existing add-items endpoint; reports added/duplicates.
- No API change expected (`items/from-traces` and `addAnnotationQueueItems` already take lists). Selection clears on filter change, like `selected`.

## Decisions
- Reuse existing modals (extended to take several trace ids) and martia components (`Checkbox`, `Button`, `DataTable`); no new styles. Per the clarifications above.

## Acceptance criteria
- [x] Rows in both views have a checkbox; the header selects the page; the bar shows the count | evidence: tests/ui/bulk-selection.test.ts (list + flat view), passing
- [x] Conversations: the modal lets the person pick which traces; dataset and queue receive exactly those | evidence: same file, queue gets traceIds [t1,t3] after unticking t2; dataset gets t1,t2 with useObservedOutput
- [x] Dataset bulk creates one version, with skipped traces reported | evidence: one `from-traces` call per submit (one major by ADR-038); skipped count in the notification. Not tried against a real API
- [x] Tests and typecheck pass; docs-site updated | evidence: `npm run typecheck` clean, `npm run build` ok, full vitest 1118 tests pass (CustomChartsPanel failed once under load, passes alone), `check-md-links.py` OK; docs-site/platform/dashboard.md "Selecting several at once"

## Assumptions
- [x] Conversation traces are fetched in the modal via the existing conversation tree endpoint | confirmed: Marta 2026-12-17
- [x] The cap of 100 counts rows when ticking; after expanding conversations into traces, the modal blocks sending if there are more than 100 traces | confirmed: Marta 2026-12-17
- [x] Selection stays after closing the dialog (cleared only with Clear or a filter change) | confirmed: Marta 2026-12-17
- [x] Existing column-index tests in pages-and-components.test.ts were shifted by the new checkbox column | confirmed: Marta 2026-12-17

## Next step
Marta validates (test plan in the hand-over), `/confirm`, `/accept`; then merge.

## History
