---
id: T-20261212-conversation-traces-badge
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/pages-and-components.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: af6d0463c7b9
sessions: cb55af82-a7e4-4803-88df-d3dbdcf77445
accepted_by: Marta
accepted_on: 2026-12-12
---
# Conversations list: show that each row holds several traces

## Request
"Podemos poner algo en la UI para que se entienda mejor? que cada fila tiene dentro mas trazas". Marta chose option 2: a label next to the ID, like `24 traces ›`, that opens the conversation when clicked.

## Clarifications
- Q: Label next to the ID or expandable rows? | A: 2 (label) | by: Marta
- Q: The Turns column shows the same number. What to do with it? | A: Quitarla | by: Marta
- Q: Show the label on rows with a single trace too? | A: Sí, siempre | by: Marta

## Target shape
```
CONVERSATION                                    | LAST ACTIVITY | ACTIVE TIME | ...
s1  [24 traces ›]                               | Dec 11 11:48  | 5.7 ms
weather-assistant
14c2ae23-767f-4a2e-b546-06aeb2ac9777 [1 trace ›]| Dec 11 11:48  | 686 µs
weather-assistant
```
No Turns column. Clicking the label opens the conversation; clicking elsewhere on the row still opens the preview.

## Decisions
- Label next to the name/ID, always shown, singular and plural (clarifications 1 and 3). Reuses `conversationsPage.count.trace`.
- Turns column removed (clarification 2).
- Dashboard only; no API change (`turnCount` already comes in each item). Merged straight to main, as CLAUDE.md allows for simple UI changes.

## Acceptance criteria
- [x] Each conversation row shows `N trace(s) ›` next to its name; there is no Turns column | evidence: new test "shows how many traces each conversation groups" passes (npm test, 1056 passed)
- [x] Clicking the label opens the conversation; clicking the row still opens the preview | evidence: same test and existing preview tests pass; not checked in a browser
- [x] Dashboard typecheck, tests and build pass | evidence: npm run typecheck ok; npm test 111 files, 1056 tests; npm run build ok
- [x] docs-site dashboard page mentions the label | evidence: docs-site/platform/dashboard.md, "Traces per conversation" bullet

## Assumptions
- [x] The preview panel figure "TURNS" is renamed to "TRACES" so both use the same word | confirmed: Marta 2026-12-12

## Next step
Merge to main (simple UI change). Person checks it in the browser, then confirms the assumption and accepts.

## History
