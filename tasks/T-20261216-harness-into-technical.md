---
id: T-20261216-harness-into-technical
status: done
phase: Dashboard UX
files:
  - dashboard/src/domain/thread-drawer.ts
  - dashboard/src/domain/harness-view.ts
  - dashboard/src/ui/components/HarnessView.vue
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/src/ui/components/ThreadTechnicalPane.vue
  - dashboard/src/ui/components/SpanHarnessFields.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/domain/harness-view.test.ts
  - dashboard/tests/domain/thread-drawer.test.ts
  - dashboard/tests/ui/conversations.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 363edd68dcab
sessions: 5b532f5a-2cb8-4915-bc80-86a0bdc18958
accepted_by: Marta
accepted_on: 2026-12-16
---
# Remove the Harness view and show its data in Technical

## Request
"esta vista del Harness es bastante fea, es terrible de hecho. Me gustaria eliminarla y que todo esté en la vista Technical y que se añada la informacion adicional cuando exista (container, y todos los atributos de weldon)"

## Clarifications
- Q: Where do the harness attributes (container, weldon.*, vcs.ref...) go in Technical? | A: Del span elegido (Recomendado): panel derecho, bajo el span seleccionado, agrupados por prefijo, solo si los tiene | by: Marta
- Q: What happens to the "What the harness did" timeline? | A: Eliminarla (Recomendado): el árbol de Technical ya muestra esos spans | by: Marta

## Target shape
Drawer views: `Technical | Business` (no `Harness`). In Technical, under the selected span's inspector, a block appears only if the span has non-core attributes:
```
container
  name            weldon-b5a660f2-t-0002
weldon.sandbox
  kind            container
  network         none
```
Header cards (sandboxes, permissions denied) stay as they are.

## Decisions
- Remove `HarnessView.vue`, the `harness` drawer view and the timeline (`harnessEvents`) | clarifications 1 and 2.
- Reuse the grouping logic of `harnessFields`, applied to one span's attributes, in a new `SpanHarnessFields` block in the Technical pane.
- Keep `harnessSummary` (header cards).

## Acceptance criteria
- [x] No `Harness` option in the view selector; `?view=harness` falls back to Technical | evidence: thread-drawer.test.ts and conversations.test.ts (view-harness absent, Technical shown)
- [x] Selecting a span with `container.*` / `weldon.*` attributes shows them grouped by prefix under its detail | evidence: conversations.test.ts finds `span-harness-fields` with `weldon-x`; harness-view.test.ts checks the grouping
- [x] A span with no such attributes shows no extra block | evidence: harness-view.test.ts and conversations.test.ts (no `span-harness-fields`)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass in `dashboard/` | evidence: typecheck clean; vitest the file suite passes (conversations 13/13); build ok

## Assumptions
- [x] Treated as a simple UI change (it removes a view and moves existing data, no new design): merge to main after validation, without a proposal in the artifact | confirmed: Marta 2026-12-16
- [x] Core prefixes (`gen_ai.`, `memtrace.`, `enduser.`) stay hidden, as before | confirmed: Marta 2026-12-16

## Next step
Marta validates in the browser (`make dashboard`), `/confirm`, `/accept`; then merge to main.

## History
