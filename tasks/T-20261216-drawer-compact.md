---
id: T-20261216-drawer-compact
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/src/ui/components/ThreadBusinessPane.vue
  - dashboard/src/domain/trace-thread.ts
  - dashboard/src/domain/thread-drawer.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs-site/
approved_by: Marta
approved_on: 2026-12-16
fingerprint: affe11b67bb5
sessions: e2ebcb6b-33df-4e2e-9e05-5500d640c227
accepted_by: Marta
accepted_on: 2026-12-16
---
# Conversation drawer: compact summary, unlimited width, user and reply in Business view

## Request
"Toda la información de threads, active time (debe llamarse latency), tokens, cost, failed spans, sandboxes, permissions denied ocupa mucho espacio. Mira como lo hace LangSmith: en la parte de summary super compacto. Quiero poder expandir el panel todo lo que quiera, sin tope. En la vista business no veo el mensaje del usuario ni el de la IA."

## Clarifications
- Q: Compact summary style | A: Una línea con iconos (failed spans, sandboxes and permissions denied only when > 0, failures in red) | by: Marta
- Q: Drawer width limit | A: Hasta pantalla completa (no maximum; minimum 560px kept; width remembered) | by: Marta

## Target shape
Header today: five or seven boxed stats with uppercase labels. After: one line under the title,
`⇆ 3 · ⏱ 8 min 42 s · ⛁ 127.3K · $0.02 · ⚠ 14 · 1 sandbox`, small text, tooltips name each metric ("Latency").
Drawer: drag the left edge up to 100% of the window. Business view: the user's message and the
assistant's reply appear as chat bubbles (root `memtrace.input`/`memtrace.output` plain text).

## Decisions
- "Active time" is renamed "Latency" (en and es). Per request.
- Root-span plain-text input is the user's message and output the assistant's reply, when the span has no roles. Cause found in real data: the root `turn` span has only `memtrace.input`/`memtrace.output`, no `gen_ai.*.messages`.

## Acceptance criteria
- [x] Summary is one compact line; "Latency" replaces "Active time" | evidence: ThreadDrawer.vue, conversations.test.ts passes
- [x] Drawer can be dragged to full window width | evidence: maxWidth = window.innerWidth (code; not tried in a browser)
- [x] Business view shows user message and assistant reply for plain-text roots (weldon harness) | evidence: new test in trace-thread.test.ts; data checked in ClickHouse (root has only memtrace.input/output); not tried in the browser
- [x] dashboard typecheck, tests and build pass | evidence: vue-tsc ok, 1099 tests ok, vite build ok

## Assumptions
- [x] Plain-text roots count as user/assistant only when the value is not JSON (structured values keep the generic look) | confirmed: Marta 2026-12-16
- [x] Single-trace drawer uses the same compact line (duration shown as Latency) | confirmed: Marta 2026-12-16

## Next step
Marta validates in the browser (`make dashboard` from this branch), `/confirm`, `/accept`, then merge.

## History
