---
id: T-20261215-responsive-dashboard
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/pages/
  - dashboard/src/ui/components/
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/styles/
  - dashboard/tests/ui/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-15
fingerprint: f470fe085449
sessions: 01e3db8e-1a14-474f-a459-9dd652a8d8ab
accepted_by: Marta
accepted_on: 2026-12-15
---
# Responsive dashboard: hidden overlay menu and every screen usable on small screens

## Request
"Revisemos el frontal en vista responsive (pantalla pequeña) y hagamos que todas las pantallas se vean bien por favor. El menú por ejemplo se tiene que colapsar y ocultar completamente y al abrirlo superponerse."

## Clarifications
- Q: From which width does the side menu hide completely? | A: Menos de 900px | by: Marta
- Q: How does the open menu look on mobile? | A: Panel completo (con textos) sobre un fondo oscuro; se cierra al tocar fuera, con Esc o al elegir una página | by: Marta
- Q: What happens with the top bar (title, date range, auto-refresh, alerts)? | A: Hamburguesa + título + alertas; filtros en una segunda fila | by: Marta
- Q: Proposal in the artifact first, or build directly? | A: Implementar directo y validas en el navegador | by: Marta

## Target shape
Below 900px:
```
┌──────────────────────────────┐
│ ☰  Overview              🔔  │  fila 1
│ [24h ▾] [Live ▾]  (scroll →) │  fila 2 (solo si la ruta tiene filtros)
├──────────────────────────────┤
│ contenido a todo el ancho    │
└──────────────────────────────┘
☰ abre el menú como panel (~280px, con textos) sobre un fondo atenuado.
```
From 900px up: the current sidebar (fixed, collapsible to icons) does not change.
Every page (overview, conversations, trace, analytics, alerts, security, review, prompts, datasets, runs, trends, admin, pricing, assistants, login) has no horizontal page scroll, tables scroll inside their own card, multi-column grids stack, and touch targets are comfortable.

## Decisions
- Breakpoint 900px, one `useIsCompact` composable (matchMedia) shared by the layout and anything that needs it (Clarification 1).
- Menu overlay reuses the existing sidebar markup in a fixed panel with a backdrop; in compact mode it never uses icon-only mode (Clarification 2).
- Audit each page at 375px and 768px and fix with existing martia components and the project CSS variables, no new styles if a component exists (CLAUDE.md).

## Acceptance criteria
- [x] At <900px the menu is fully hidden; ☰ opens it as an overlay with backdrop; closes on backdrop, Esc, X and navigation | evidence: `npx vitest run tests/ui/responsive-menu.test.ts`, 3 passed (jsdom; not seen in a real browser)
- [x] At >=900px the layout is unchanged | evidence: same test (no ☰, no `compact` class); all new rules live under `.compact` / `@media (max-width: 899px)`
- [x] Top bar shows ☰, title and alerts; the filters move to a second row | evidence: CSS in `MainLayout.vue` (`.shell.compact .topbar`), not checked visually
- [ ] No page has horizontal page scroll at 375px or 768px | evidence: none yet. No browser was available, so pages were fixed from reading their CSS (13 pages + shared components). Marta checks it with the test plan.
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: typecheck clean, 1067 tests passed, build OK
- [x] The responsive convention is written in `docs/ui-conventions.md` | evidence: section «Vista compacta»; `check-md-links.py` OK

## Assumptions
- [x] Pages were adjusted from their CSS, without seeing them in a browser: some spots may still overflow at 375px. | confirmed: Marta 2026-12-15
- [x] Fixed widths over 200px in shared components became `min(Npx, 100%)`; pages without grids (Trends, PartnerClients, ChartCatalog, AssistantDetail, Admin members/experiment) were not changed because no fixed width was found. | confirmed: Marta 2026-12-15
- [x] `docs-site/` not updated: the change is layout only and the public docs say nothing about screen sizes. | confirmed: Marta 2026-12-15
- [x] Seen, not fixed: `MainLayout.vue` reads `navCanRead` inside a watch declared before it (`immediate: true`); it only fails if the layout mounts with an experiment route already resolved. | confirmed: Marta 2026-12-15

## Next step
Marta validates with the test plan, then `/confirm` and `/accept`; merge after that.

## History
- 2026-12-15 definition written in worktree `.worktrees/responsive-dashboard` (branch `feat/responsive-dashboard`).
- 2026-12-15 built and verified with tests; pushed for validation.
