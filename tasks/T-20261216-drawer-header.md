---
id: T-20261216-drawer-header
status: done
phase: Dashboard UX
depends_on: T-20261216-drawer-compact
files:
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/tests/ui/conversations.test.ts
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 86c9d3c7e990
sessions: 7eef7e81-6109-4832-af07-ac07b480bf93
accepted_by: Marta
accepted_on: 2026-12-16
---
# Conversation drawer: compact header

## Request
"Toda la parte de arriba antes del summary y tal, ¿podemos compactarla para que ocupe menos alto?"

## Clarifications
- Q: How to compact the header (today 6 bands: bar, VIEW/DETAIL, title, subtitle, metrics, labels) | A: Fusionar en 3 filas: fila 1 Conversation + ID + botones; fila 2 VIEW + DETAIL a la izquierda con subtítulo y métricas en una línea a la derecha; fila 3 título | by: Marta
- Q: The "Labels, evaluations and review queues" row | A: Más fina, mismo despliegue (menos padding, sigue plegada) | by: Marta

## Target shape
```
Conversation 13b36085 Copy ID            [Annotate][Add to queue][Add to dataset] ✕
VIEW [Technical|Business] DETAIL [Whole conversation]   weldon · Dec 16 · 3 threads · ⇆3 ⏱8 min ⛁127K $0.02
Hola caracola, crea un fichero hola.txt ...
LABELS, EVALUATIONS AND REVIEW QUEUES (thin row)                                   +
```
Only `ThreadDrawer.vue` layout changes; same data, same test ids, same i18n keys.

## Decisions
- Subtitle and metrics move to the controls row, right-aligned, wrapping under on narrow widths. Per clarification 1.
- The labels Disclosure gets less vertical padding through a scoped `:deep` override in the drawer. Per clarification 2.

## Acceptance criteria
- [x] Header (everything above Summary) is shorter: 6 bands to 3 | evidence: layout in ThreadDrawer.vue; not seen in a browser
- [x] Dashboard typecheck, tests and build pass | evidence: vue-tsc ok, 1099 tests ok, vite build ok

## Assumptions
- [x] Prompt chips and commit line (technical view) stay on their own line below the title, only when present | confirmed: Marta 2026-12-16
- [x] Simple UI change: merged to main directly, per CLAUDE.md | confirmed: Marta 2026-12-16

## Next step
Marta checks it in the browser, `/confirm`, `/accept`; then merge to main.

## History
