---
id: T-20261223-conversations-infinite-scroll
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/InfiniteScroll.vue
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/tests/ui/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: cb301f916ac6
sessions: 7a7ebc8c-9aed-4290-98a1-4d0a3b7242c2
accepted_by: Marta
accepted_on: 2026-12-23
---
# Load more conversations automatically on scroll

## Request
"no me gusta el boton de \"cargar mas\", ¿podriamos tener algo mas bonito?"

## Clarifications
- Q: Instead of the "Cargar más" button: automatic loading, centered footer or pagination? | A: Carga automática (Recomendado) | by: Marta

## Target shape
```
| ... last row                                        |
|              (spinner) Cargando…                    |   only while loading
|   50 conversaciones                                 |   footer with padding, no button
```
Reaching the end of the list loads the next page. On failure the existing error banner with
"Retry" shows and nothing retries on its own.

## Decisions
- Automatic loading, no button (clarification 1).
- New `InfiniteScroll.vue` (IntersectionObserver sentinel + `Spinner`), used by both views
  (conversations and traces), which share the footer.

## Acceptance criteria
- [x] Scrolling to the end loads the next page without clicking, in both views | evidence: unit tests infinite-scroll.test.ts and page tests pass, and code review of InfiniteScroll.vue / ConversationsPage.vue; not checked in a browser by the agent, pending Marta before /accept
- [x] A page that does not fill the screen keeps loading until it does or there is no more | evidence: unit tests infinite-scroll.test.ts and page tests pass, and code review of InfiniteScroll.vue / ConversationsPage.vue; not checked in a browser by the agent, pending Marta before /accept
- [x] A failed load shows the error with Retry and does not loop | evidence: unit tests infinite-scroll.test.ts and page tests pass, and code review of InfiniteScroll.vue / ConversationsPage.vue; not checked in a browser by the agent, pending Marta before /accept
- [x] The footer has padding and no "Cargar más" button | evidence: unit tests infinite-scroll.test.ts and page tests pass, and code review of InfiniteScroll.vue / ConversationsPage.vue; not checked in a browser by the agent, pending Marta before /accept
- [x] `npm run typecheck`, `npm test`, `npm run build` pass in `dashboard/` | evidence: typecheck clean, 1219 tests passed, build ok

## Assumptions
- [x] The footer drops "hay más", since the next page loads by itself | confirmed: Marta 2026-12-23
- [x] No docs-site change: the button is not documented there | confirmed: Marta 2026-12-23

## Next step
Accepted; merged into main.

## History
