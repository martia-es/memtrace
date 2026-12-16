---
id: T-20261216-conversations-table
status: done
phase: Dashboard UX
depends_on: T-20261215-harness-foundation
review: human
files:
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/pages-and-components.test.ts
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: bc566696ab07
sessions: f712e875-64a4-4397-aa4d-4f04f79add22
accepted_by: Marta
accepted_on: 2026-12-16
---
# Conversations table, thread-style (LangSmith-like)

## Request
"Adaptar la tabla de conversaciones a lo que te enseño en la captura de LangSmith (Threads). No pierdas nuestros estilos." Proposal approved in the design canvas, artboard 141 (https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD): "La columna en vez de llamarse Active quiero que se llame latency y el p50 y p95 no lo quiero ahí". Then: "Aplícalo en el dashboard".

## Clarifications
- Q: Scope: dashboard only with the data that exists today, or also API (facets with counts, real last reply)? | A: Solo dashboard, con lo que hay (Last output = the one-sentence summary, Last error = the error of that summary, facets are the filters that already exist, no counters; the rest goes to the backlog) | by: Marta
- Q: Order with the `harness` worktree, which is also adding the Harness column to this table? | A: Esperar a que se fusione harness; start from main once it is merged | by: Marta
- Q: What happens below ~1700 px with 15 columns? | A: Scroll lateral con primeras columnas fijas (inside the card, Turns and First input stay fixed); no Columns picker yet | by: Marta
- Q: Keep the current controls (Conversations/Traces, All/With errors, version filter, search, KPI cards)? | A: Sí, todos, en una sola barra; the 5 KPIs become one «Stats» line | by: Marta
- Q: Which columns and names does the table have (asked while editing proposal 141 in the design canvas)? | A: Turns, First input, Last output, Conversation, Last error, Last activity, Latency (was Active time), Tokens, Cost, Status, Prompt, Harness, Note (annotation), Feedback; no P50/P99 | by: Marta

## Target shape
One line per conversation (about 40 px), no subtitle line and no stacked «sheets»; the trace count becomes the first column (⇆ 3).

```
[ ] Turns | First input | Last output | Conversation | Last error | Last activity | Latency | Tokens | Cost | Status | Prompt | Harness | Note | Feedback
```

- Toolbar in one row: Filters button (opens the facet panel with the existing filters: status / errors, prompt, code version), Conversations/Traces, All/With errors, search, and a «Stats» line on the right (conversations · traces · P95 · errors · tokens).
- Latency = today's `activeMs`, shown as a chip in red when slow. Last output and Last error come from the existing one-line story (`conversationStory`); error text in red.
- Table scrolls sideways inside its card; checkbox/Turns/First input stay sticky on the left.
- Only martia components via `dashboard/src/ui/components/` (`DataTable`, `Pill`, `StatusChip`, `SegmentedControl`, `TextInput`, `Select`, `Button`), `--mt-*` tokens, no new gradients. The Traces (flat) view is not changed.

## Decisions
- Dashboard only; no new API fields (clarification 1). Pending, to go to `docs/backlog.md`: facet counters, real last reply, P50/P99 per conversation, Columns picker.
- Start from main after `T-20261215-harness-foundation` is merged, so the Harness column is already there (clarification 2).
- No ADR: it is a screen change, not an architecture decision. Convention (one-line rows, sticky first columns) goes to `docs/ui-conventions.md`.

## Acceptance criteria
- [x] Conversations list shows the 14 columns above, one line per row, with the names in the proposal (Latency, not Active time) | evidence: `pages-and-components.test.ts` checks the 14 headers and 2 rows for 2 conversations (no stacked sheets); passes
- [x] No P50/P99 columns; KPIs shown as one Stats line | evidence: no P50/P99 in the header list asserted by the test; `data-testid="stats"` test passes
- [x] Filters button opens a panel with the existing filters; URL query keeps working (reload keeps filters) | evidence: `revision-filter.test.ts` (harness and version filters write to the URL and call the API) passes; panel toggle test passes. Not tried by hand with a reload
- [x] Sideways scroll inside the card with the first columns fixed; no page-level horizontal scroll at 1440 px | evidence: checked in the browser by Marta (2026-12-16): all ok
- [x] Traces (flat) view and the selection / preview panel behave as before | evidence: the other tests of the page (preview, flat view, empty states, live refresh) pass; `TraceTable` untouched
- [x] `npm run typecheck`, `npm test`, `npm run build` pass in `dashboard/`; `python3 scripts/check-md-links.py` passes | evidence: typecheck clean, 119 files / 1092 tests passed, build ok, 219 Markdown files without broken links
- [x] Checked in the browser at 1440 px and 1920 px, light and dark | evidence: checked in the browser by Marta (2026-12-16): all ok

## Assumptions
- [x] Last output uses the story text (one sentence), so it can read «Answered using retrieved documents.» instead of the agent's real last reply | confirmed: Marta 2026-12-16
- [x] When the story is an error or a warning, the sentence is shown in Last error and Last output shows «–» (so it is not repeated in both columns); a guardrail block or a recovered tool failure counts as a warning | confirmed: Marta 2026-12-16
- [x] The facet panel is hidden by default and opens from Filters (it starts open if a harness or version filter arrives in the URL); it holds the Harness and Code version selects; All / With errors stay in the bar | confirmed: Marta 2026-12-16
- [x] Note and Feedback keep their current chips (`AnnotationChip`, `FeedbackChip`) with the short column titles shown in the proposal | confirmed: Marta 2026-12-16
- [x] No selection checkbox column (nothing uses it yet), so there are 14 columns, not 15 | confirmed: Marta 2026-12-16
- [x] The Harness column keeps the harness pill and the «N denied» pill that already existed in the name cell | confirmed: Marta 2026-12-16
- [x] Latency is red from 5 s of active time (the same threshold as the «Slow» quick view) | confirmed: Marta 2026-12-16
- [x] The test file in `files` was corrected from a non-existent path to `dashboard/tests/ui/pages-and-components.test.ts`; `revision-filter.test.ts` was not changed | confirmed: Marta 2026-12-16
- [x] `docs/backlog.md` was not edited (not in `files`); the pending items are listed in the hand-over: facet counters, real last reply, P50/P99 per conversation, Columns picker | confirmed: Marta 2026-12-16

## Next step
Person checks the screen in the browser (test plan in the hand-over), then `/confirm`, `/accept` and merge to main. Then add the pending items to `docs/backlog.md`.

## History
- 2026-12-16: definition written from the approved proposal 141 and the answers above.
- 2026-12-16: built on top of main (harness merged); tests, typecheck and build pass; browser check pending (extension not connected).
