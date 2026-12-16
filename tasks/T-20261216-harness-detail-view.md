---
id: T-20261216-harness-detail-view
status: done
phase: Observability for harnesses (2 of 4)
depends_on: T-20261215-harness-foundation
review: human
files:
  - dashboard/src/domain/harness-view.ts
  - dashboard/src/ui/components/HarnessView.vue
  - dashboard/src/ui/pages/ConversationDetailPage.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 94620ecd1878
accepted_by: Marta
accepted_on: 2026-12-16
---
# "Harness" view in the conversation detail

## Request
"Haz el resto de tareas por favor" (Marta, 2026-12-16), after approving the proposal "MemTrace · Vista de harnesses".
Task 2 of 4: in the conversation detail, a third view "Harness" next to Table and Tree, with a timeline of what the
harness did and a panel with the fields the harness reports.

## Clarifications
- Q: Four tasks in order, one branch each, without waiting for validation between them? | A: Seguidas, una rama por tarea | by: Marta
- Q: Which harnesses are recognised? | A: Lista de nombres + weldon.* (task 1) | by: Marta
- Q: Where do events and dynamic fields come from? | A: not asked, assumption 1 | by: Claude

## Target shape
No API or migration: `GET /conversations/:id/tree` already returns every span with its `attributes`.
```
dashboard/src/domain/harness-view.ts      harnessEvents(turns), harnessFields(turns), harnessSummary(turns)
dashboard/src/ui/components/HarnessView.vue   left: timeline; right: "From the harness" fields grouped by prefix
ConversationDetailPage.vue                    third SegmentedControl option "Harness" (only when conversation.harness),
                                              Harness pill next to the title, Sandboxes and Permissions denied stats
```
Timeline kinds (core, from OTel GenAI + the shared vocabulary): turn (`invoke_agent`), model (`chat`), tool
(`execute_tool`), permission (`weldon.approval.decision = approved`), denied (`rejected` or `weldon.sandbox.denied`),
change (`weldon.change.files`), check (`weldon.check.name`), transition (`weldon.transition.from`), delivery
(`weldon.delivery.mode`). Fields panel: every span attribute that is not `gen_ai.*`, `memtrace.*` or `enduser.*`,
grouped by prefix (first two segments), with the values seen. Pure presentation, martia components only.

## Decisions
- Computed in the dashboard from the tree endpoint: no new API surface, so nothing to version (assumption 1).
- The view appears only for conversations with a harness (task 1 field); others keep Table | Tree.

## Acceptance criteria
- [x] A Weldon conversation shows a third "Harness" view; a conversation without a harness does not. | evidence: dashboard/tests/ui/conversations.test.ts, 1081 tests pass
- [x] The timeline lists turns, model calls, tools, permissions, denials, changes, checks, transitions and deliveries in time order, denials in red. | evidence: dashboard/tests/domain/harness-view.test.ts passes
- [x] The right panel groups the non-core attributes by prefix; core attributes are not repeated. | evidence: harness-view.test.ts (harnessFields) passes
- [x] `dashboard`: `npm run typecheck`, `npm test`, `npm run build`. | evidence: typecheck clean, vitest 1081 passed, vite build OK
- [x] `docs-site` describes the view. | evidence: docs-site/platform/dashboard.md +6 lines

## Assumptions
- [x] 1. Events and fields are derived client-side from the tree endpoint; if a conversation has more turns than the tree loads, the view covers the loaded turns only. | confirmed: Marta 2026-12-16
- [x] 2. Other harnesses show whatever core events they emit (turns, model calls, tools); permissions and changes appear only if they use the `weldon.*` names. | confirmed: Marta 2026-12-16
- [x] 3. "Pin as column" from the design is left out (it belongs to task 4, saved views). | confirmed: Marta 2026-12-16

## Next step
Person validates (plan in chat), `/confirm`, `/accept`, merge after task 1.

## History
- 2026-12-16 created in worktree `.worktrees/harness-detail`, branch `feat/harness-detail` (from `feat/harness-foundation`).
