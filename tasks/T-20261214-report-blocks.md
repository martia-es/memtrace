---
id: T-20261214-report-blocks
status: done
phase: Dashboard UX
review: human
files:
  - migrations/postgres/
  - kustomization.yaml
  - k8s/
  - deploy/helm/
  - api/src/domain/identity.ts
  - api/src/domain/metric-report.ts
  - api/src/application/ports/identity-repository.ts
  - api/src/adapters/outbound/postgres/postgres-identity-repository.ts
  - api/src/adapters/inbound/http/
  - api/src/app/api/v1/experiments/[experimentId]/reports/
  - api/tests/
  - dashboard/src/application/identity-api.ts
  - dashboard/src/adapters/outbound/http-identity-api.ts
  - dashboard/src/domain/
  - dashboard/src/ui/components/
  - dashboard/src/ui/pages/MetricsPage.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/
  - docs-site/platform/dashboard.md
  - docs/adrs/README.md
  - docs/adrs/ui/adr-107-report-layout-document.md
  - docs/ui-conventions.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 6f50683b32b3
sessions: e5655c14-11cd-4dbf-b532-8dcae7941fd3
accepted_by: Marta
accepted_on: 2026-12-14
---
# Reports with tabs, sections and blocks

## Request
"Me gustaría que le diésemos más cariño a la vista de los informes (...) no queda una vista compacta y bien estructurada (con títulos, con pestañas, ...). ¿Cómo podemos dar más flexibilidad aquí?" And about the mock: "en la parte de Add, en vez de ser botones sin más, se vea una preview de cómo es cada componente". Approved mock: "me encanta".

## Clarifications
- Q: What should be creatable inside a report? | A: Pestañas, Secciones con título, Bloques de texto, Cifras KPI | by: Marta
- Q: How do we make charts more compact? | A: Libre, el tamaño que elija el usuario como está ahora | by: Marta
- Q: What happens to the email with the new structure? | A: Respetar tal cual la plantilla del informe, con estilos, componentes, todo | by: Marta
- Q: Where does each KPI figure come from? | A: Gráfico guardado tipo número | by: Marta
- Q: What format do text blocks accept? | A: Markdown básico | by: Marta
- Q: What happens to existing reports? | A: Igual que ahora (no tabs or sections shown until added; same chart positions) | by: Marta
- Q: How is it delivered? | A: En dos partes (first tabs, sections and blocks; then the email with chart images) | by: Marta
- Q: Mock with the block previews in «Add a block»? | A: me encanta | by: Marta

## Target shape
Mock: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD (artboard «Reports · tabs, sections, blocks», parts A and B).

```
Tool usage                    [Send by email] [Edit layout] [Delete]
[ Overview ]  Tools   Models                        <- tabs
▾ Volume                                            <- collapsible section
  [1,284 model calls] [402 ms] [2.1%]               <- KPI blocks
  [ donut ] [ bars ]                                <- chart blocks, free size
▸ LLM providers
Edit: ADD A BLOCK  [preview Saved chart] [preview KPI] [preview Text] [preview Section]   + Tab
```

Stored as one document per report:
```
layout = { tabs: [ { id, title, sections: [ { id, title|null, blocks: [
  { id, type: "chart"|"kpi", customMetricId, x, y, w, h },
  { id, type: "text", markdown, x, y, w, h } ] } ] } ] }
```
API: `GET report` returns `layout` plus the chart definitions; `PUT .../reports/{id}/layout` replaces the whole document (replaces `PUT .../charts`).

Out of this task: the email with the report design and chart images (second task). Until then the current text email lists the charts in the report's order.

## Decisions
- Tabs, sections, KPI, text and chart blocks; free drag and resize (clarifications 1 and 2).
- KPI blocks only offer saved charts of type number; text is basic Markdown; existing reports look the same.
- The layout is one JSONB document on `metric_reports`, not four tables: the editor already saves the whole state at once. ADR-107 records it.
- The migration copies `metric_report_charts` into the document and keeps the old table untouched (nothing is deleted).

## Acceptance criteria
- [x] An existing report shows the same charts in the same positions, with no tab bar or section headers | evidence: migration tried on a throwaway Postgres; Marta tried it in the browser
- [x] Tabs and sections can be added, renamed, reordered and deleted, and survive a reload | evidence: Marta tried it in the browser
- [x] «Add a block» shows the four preview cards of the mock; chart, KPI and text blocks can be added, resized and removed | evidence: `tests/ui/report-view.test.ts`; Marta tried it in the browser
- [x] Text blocks render basic Markdown and never execute HTML or `javascript:` links | evidence: `tests/ui/report-blocks.test.ts` (javascript: stays text, HTML stays text; rendered without v-html)
- [x] Deleting a saved chart removes it from the reports that used it without errors | evidence: unit test of the pruning; Marta tried it in the browser («probado y todo ok»)
- [x] `npm run typecheck` and `npm test` pass in `api/` and `dashboard/`; Helm parity check passes | evidence: after merging main, api 1402 and dashboard 1040 tests pass; «Chart matches Kustomize» passes in PR #55
- [x] `docs-site/platform/dashboard.md` explains tabs, sections and blocks | evidence: section «Reports» rewritten; `check-md-links.py` OK

## Assumptions
- [x] The tab bar is hidden while there is a single unnamed tab | confirmed: Marta 2026-12-14
- [x] Sections can be collapsed while viewing; the collapsed state is not saved | confirmed: Marta 2026-12-14
- [x] A block is moved between sections or tabs with a «Move to» menu, not by dragging across them | confirmed: Marta 2026-12-14
- [x] The Markdown renderer is a small one of our own (bold, italic, lists, links, subtitles), with no new dependency | confirmed: Marta 2026-12-14
- [x] The same saved chart may appear in several blocks of a report | confirmed: Marta 2026-12-14
- [x] New blocks go to the last section of the current tab; with several sections a selector in «Add a block» chooses another | confirmed: Marta 2026-12-14
- [x] KPI blocks have no header: chart name above the big number | confirmed: Marta 2026-12-14

## Next step
Marta checks it in the browser (`make api dashboard migrate-postgres` from the worktree), then the remaining criteria are ticked and it is merged. Migration 057 was tried on a throwaway Postgres (old charts copied with their positions, running it twice changes nothing).

## History
