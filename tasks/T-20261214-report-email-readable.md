---
id: T-20261214-report-email-readable
status: done
phase: Dashboard UX
depends_on: T-20261214-report-email
review: human
files:
  - api/src/domain/report-email.ts
  - api/src/adapters/outbound/email/
  - api/tests/adapters/report-email.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 7095513c043b
sessions: 06b81b37-377c-4a0e-9d6f-742a30797401
accepted_by: Marta
accepted_on: 2026-12-14
---
# Readable report email

## Request
"mira que mal se ve el correo que llega cuando le damos a \"send by email\" desde Memtrace en un report".

## Clarifications
- Q: Proposal «Correo del informe (propuesta)» in the artifact: every chart full width (KPIs in a row), horizontal bars with full names, button on top, empty tabs and repeated titles hidden. Does it fit? | A: ok | by: Marta

## Target shape
Artboard «Correo del informe (propuesta)» in https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD.

```
MemTrace / <report>                         [Ver informe en vivo]
<agent> · <period>
Tab title
[ KPI ] [ KPI ]                             <- consecutive KPIs share a row
[ chart, full width ]                       <- one per row
  get_weather       ███████████  73 %
  consultar_pedido  ███          17 %
[ lines, full width ]
```

## Decisions
- Replaces the "same columns as the report" decision of T-20261214-report-email (see Clarifications).
- Blocks are ordered top to bottom, left to right, as in the report.

## Acceptance criteria
- [x] Every chart, table and text block takes the full width of the email; consecutive KPIs share a row | evidence: test «lets consecutive KPIs share one»; headless Chrome screenshot of the test preview
- [x] Pie and grouped bar charts show as horizontal bars with every name and value readable | evidence: test «writes bars with full names»; same screenshot
- [x] The «Ver informe en vivo» button is at the top | evidence: same screenshot
- [x] A tab with no blocks does not appear, and a section title equal to its tab title is not repeated | evidence: test «leaves out empty tabs»
- [x] `npm run typecheck` and `npm test` pass in `api/` | evidence: typecheck OK; 1407 tests pass, 259 skipped
- [x] `docs-site/platform/dashboard.md` describes the new layout | evidence: paragraph rewritten; check-md-links OK (186)

## Assumptions
- [x] Pie charts become bars showing the percentage of the total; bar charts show the value | confirmed: Marta 2026-12-14
- [x] The horizontal bars are HTML tables (real text), not images; only line and area charts stay as images | confirmed: Marta 2026-12-14
- [x] At most four KPIs per row | confirmed: Marta 2026-12-14
- [x] Sections with no blocks are left out too, and bars are sorted from highest to lowest | confirmed: Marta 2026-12-14

## Next step
Marta sends a real report after `make api` from the worktree and checks it in Gmail; then merge. Not checked in a real email client.

## History
