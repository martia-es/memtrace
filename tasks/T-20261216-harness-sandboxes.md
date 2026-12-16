---
id: T-20261216-harness-sandboxes
status: done
phase: Observability for harnesses (3 of 4)
depends_on: T-20261216-harness-detail
review: human
files:
  - migrations/clickhouse/025_sandbox_id.sql
  - deploy/helm/memtrace/migrations/clickhouse/025_sandbox_id.sql
  - kustomization.yaml
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 983d16a766f2
accepted_by: Marta
accepted_on: 2026-12-16
---
# Sandboxes screen

## Request
"Haz el resto de tareas por favor" (Marta, 2026-12-16). From the approved proposal: which sandboxes were created,
which exist, and what was done in each. Task 3 of 4. Weldon was changed first (commit `4f52040` in the Weldon repo) so it
reports each container's life and tags its commands with `container.name`.

## Clarifications
- Q: First Weldon, then this screen, or derive sandboxes from commands only? | A: Primero Weldon, luego esa pantalla | by: Marta
- Q: Four tasks in order, one branch each? | A: Seguidas, una rama por tarea | by: Marta
- Q: How is the state of a sandbox known? | A: from the proposal Marta approved: only the last state the harness reported, plus "No signal" after about 30 minutes | by: Marta

## Target shape
```
migrations/clickhouse/025_sandbox_id.sql     SandboxId = container.name, or container.id as fallback (MATERIALIZED + index)
api   GET /sandboxes?harness=&from=&to=      list; state computed from the last signal (running | stopped | no_signal after 30 min)
api   GET /sandboxes/{id}                    detail + activity (max 500 events); needs trace:read_technical (carries command arguments)
dashboard  /e/:id/sandboxes                  "Sandboxes" under Observe: table, harness and state filters, note on how the state is known,
                                             and the activity of the selected sandbox (refused commands marked)
```
Conversation list: `sandboxCount` now counts distinct `SandboxId`.

## Decisions
- Identity is `container.name` (stable, one per task); `container.id` only as fallback (assumption 1).
- The detail asks for `trace:read_technical`, like spans and the conversation tree, because it shows command arguments (assumption 2).
- State is computed in the service from the last lifecycle event and the age of the last signal.

## Acceptance criteria
- [x] After the migration, a span with `container.name` (or only `container.id`) fills `SandboxId`. | evidence: harness.test.ts (integration, throwaway ClickHouse with migrations 001-025): passes
- [x] The list shows each sandbox with state In use / Stopped / No signal, last signal, commands and refused commands. | evidence: harness.test.ts + handlers.test.ts pass
- [x] A sandbox with `stopped` as last event is Stopped; one in use and silent for more than 30 minutes is No signal. | evidence: harness.test.ts passes (state computed from last event and age)
- [x] Selecting a sandbox lists, in time order, the events and commands in it; refused ones are marked. | evidence: harness.test.ts passes (activity in time order, refused marked)
- [x] Another experiment cannot read a sandbox (404). | evidence: harness.test.ts + handlers.test.ts pass (404)
- [x] `api`: `npm run typecheck`, `npm test`, `npm run test:integration` (needs ClickHouse); `dashboard`: `npm run typecheck`, `npm test`, `npm run build`. | evidence: api typecheck clean, 1412 unit tests pass; dashboard typecheck clean, build OK, 1084/1085 pass (CustomChartsPanel timeout, passes alone); integration: harness.test.ts passes, but overview-totals (2) and prompt-evidence (1) fail on a fresh container and were not touched by this task

## Assumptions
- [x] 1. `container.name` is the identity because Weldon creates one container per task with a stable name; a harness that only sends `container.id` still works. | confirmed: Marta 2026-12-16
- [x] 2. No new audit action is added for opening a sandbox; the permission is the existing technical one. | confirmed: Marta 2026-12-16
- [x] 3. A sandbox deleted outside a session is not reported by Weldon, so it ends as "No signal" (documented). | confirmed: Marta 2026-12-16
- [x] 4. The "Sandboxes" menu entry is always visible, even for organisations with no harness data (the page explains how to get sandboxes). | confirmed: Marta 2026-12-16
- [x] 5. Only Weldon reports sandbox lifecycle today; Claude Code, Pi and others show sandboxes only if they send the same attributes. | confirmed: Marta 2026-12-16

## Next step
Person validates (plan in chat), `/confirm`, `/accept`.

## History
- 2026-12-16 created in worktree `.worktrees/harness-sandboxes`, branch `feat/harness-sandboxes` (from `feat/harness-detail`).
