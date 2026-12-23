---
id: T-20261223-conversations-filters
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/ui/components/ConversationSearchBar.vue
  - dashboard/src/ui/components/ConversationFacets.vue
  - dashboard/src/ui/components/ConversationFilterBuilder.vue
  - dashboard/src/domain/conversation-filter.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 83a63958c2f7
sessions: 7e3754aa-c871-4ddd-b5e0-284724c19dce
accepted_by: Marta
accepted_on: 2026-12-23
---
# New filter layout for Conversations

## Request
"no me gusta la fila de filtros, quiero algo mas atractivo y sencillo". Then: "Algo como la A y en esta direccion" (LangSmith screenshot), and "asi ok" to proposal 154 in the design canvas.

## Clarifications
- Q: Which layout? | A: "Algo como la A y en esta direccion" + screenshot; "asi ok" to board 154 | by: Marta
- Q: What happens with the other figures (traces, p95, error rate, tokens)? | A: Siempre visibles | by: Marta
- Q: How does the side filter panel appear on entering? | A: Abierto y recuerda | by: Marta
- Q: The design has OK and With errors checkboxes; filtering only OK needs an API change. | A: Solo «With errors» | by: Marta

## Target shape
Canvas board 154 (https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD), with all five figures visible:

```
[🔍 [in Anywhere ▾] Search conversations…                                  ]
[Hide filters] [Conversations|Traces]      [Reset] [Columns]  STATS 682 · 948 · 14 s · 13% · 1.2M
┌ Status ☐ With errors ┐ ┌ table ................................... ┐
│ Latency  [min][max]  │ │                                           │
│ Tokens / Cost / Turns│ │                                           │
│ Code version ☐ …     │ │                                           │
│ Harness ☐ …          │ │                                           │
└──────────────────────┘ └───────────────────────────────────────────┘
```
Scope menu: Anywhere / Input / Output / Errors, each with one line of explanation, next to a small conversation diagram (turns with llm and tool steps).

## Decisions
- UI only: same URL parameters and API calls (Clarification 4).
- Min/max fields write metric filters `gte` / `lte` in `?mf=`; `ConversationFilterBuilder` is removed.
- Figures stay in the toolbar row (Clarification 2); panel open state is stored in `localStorage` (Clarification 3).
- Traces mode shows no min/max ranges (the API does not filter traces by them), as told with board 154.

## Acceptance criteria
- [x] The search bar spans the width and the scope menu changes `?in=`. | evidence: Marta lo validó en el navegador el 2026-12-23 ("Del 1 todo ok"); typecheck, 1187 tests y build pasan
- [x] The side panel is open the first time, can be hidden and stays hidden after reload. | evidence: test `hides the filter panel and remembers it` passes
- [x] With errors, min/max, code version and harness filter the list; Reset clears them. | evidence: conversation-filters and revision-filter tests pass
- [x] The five figures are visible and Conversations/Traces and Columns still work. | evidence: Marta lo validó en el navegador el 2026-12-23 ("Del 1 todo ok"); typecheck, 1187 tests y build pasan
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/`; checked in the browser in light and dark. | evidence: Marta lo validó en el navegador el 2026-12-23 ("Del 1 todo ok"); typecheck, 1187 tests y build pasan

## Assumptions
- [x] Code version and harness are checkboxes with one selection at a time (the API takes one value). | confirmed: Marta 2026-12-23
- [x] In Traces mode the "slow (> 5 s)" quick view becomes a checkbox under Status. | confirmed: Marta 2026-12-23
- [x] Filters that have no field in the panel (error count, `>` or `=` from an old link) stay as removable chips. | confirmed: Marta 2026-12-23
- [x] Below 900 px the panel starts closed and stacks above the table. | confirmed: Marta 2026-12-23

## Next step
Ya está en main. Falta `/confirm` y `/accept`.

## History
- 2026-12-23: created; design approved on canvas board 154.
- 2026-12-23: validada por Marta; pasa a verificación.
