---
id: T-20261214-report-email
status: done
phase: Dashboard UX
depends_on: T-20261214-report-blocks
review: human
files:
  - api/package.json
  - api/package-lock.json
  - api/Dockerfile
  - api/next.config.mjs
  - api/next.config.ts
  - api/assets/
  - api/src/domain/
  - api/src/application/ports/email-sender.ts
  - api/src/adapters/outbound/email/
  - api/src/adapters/inbound/http/schemas.ts
  - api/src/app/api/v1/experiments/[experimentId]/reports/[reportId]/send/route.ts
  - api/src/dependency-container.ts
  - api/tests/
  - dashboard/src/application/identity-api.ts
  - dashboard/src/adapters/outbound/http-identity-api.ts
  - dashboard/src/ui/components/MetricReportView.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/
  - docs-site/platform/dashboard.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: b31341b30d6a
sessions: e5655c14-11cd-4dbf-b532-8dcae7941fd3
accepted_by: Marta
accepted_on: 2026-12-14
---
# Report email with the report's design

## Request
"Respetar tal cual la plantilla del informe, con estilos, componentes, todo", and "dale a la segunda parte".

## Clarifications
- Q: What happens to the email with the new structure? | A: Respetar tal cual la plantilla del informe, con estilos, componentes, todo | by: Marta
- Q: Who draws the chart images? | A: El servidor | by: Marta
- Q: How are side by side blocks laid out in the email? | A: Mismas columnas | by: Marta
- Q: What content is sent, given an email has no clickable tabs? | A: Todo el informe | by: Marta

## Target shape
Part C of the mock https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD (artboard «Reports · tabs, sections, blocks»).

```
Subject: Informe "Tool usage" — weather-assistant (MemTrace)
Tool usage · last 90 days
Overview                                   <- each tab, one under another
  Volume                                   <- sections, expanded
  [1,284 model calls] [402 ms] [2.1%]      <- KPI: real text, not images
  [ donut.png ] [ bars.png ]               <- charts as inline PNG, same columns
Tools
  notes in Markdown, tables as HTML tables
View the live report in MemTrace →
```

`POST .../reports/{id}/send` gets `{ toEmails, from?, to? }`: the period selected on screen.

## Decisions
- The API draws the charts (ECharts server rendering to SVG, converted to PNG with `@resvg/resvg-js`, plus a bundled open-licence font): two new dependencies. This allows scheduled sends later, which are out of this task.
- Text, KPI figures and tables are HTML; only charts are images. Images travel inside the email, with no public URL.
- The chart styling and business names are reproduced in the API (the dashboard code cannot be imported from its Docker context).
- Every name and text written by a person is escaped (today report and chart names are not).

## Acceptance criteria
- [x] The email received shows tabs, sections, KPI, text and charts in the same order and columns as the report | evidence: Marta sent a real email («probado y todo ok»)
- [x] Charts show the same values, colours and business names as on screen, for the period selected | evidence: same real email
- [x] The API image builds and draws the charts inside the container (the font is found) | evidence: `docker build` OK; inside the container resvg renders text with the bundled font (1393 bytes against 176 without it)
- [x] HTML in a report name, chart name or text block arrives as text | evidence: `tests/adapters/report-email.test.ts`
- [x] A chart that fails to compute shows a notice in its place and the email is still sent | evidence: same test (content); the route catches the error per chart
- [x] `npm run typecheck` and `npm test` pass in `api/` and `dashboard/` | evidence: api 1406 and dashboard 1040 tests pass
- [x] `docs-site/platform/dashboard.md` describes the new email | evidence: «Send by email» paragraph rewritten; links OK

## Assumptions
- [x] The email is always in the light theme, with MemTrace's default chart colours | confirmed: Marta 2026-12-14
- [x] The period used is the one selected on screen | confirmed: Marta 2026-12-14
- [x] The email text stays in Spanish, like today | confirmed: Marta 2026-12-14
- [x] Built-in step names and number formats in the email are in Spanish, even if the screen is in English | confirmed: Marta 2026-12-14
- [x] The donut is drawn smaller than on screen so its labels fit in half a column | confirmed: Marta 2026-12-14
- [x] If the email provider rejects the message, the dialog now shows an error instead of «Sent» | confirmed: Marta 2026-12-14

## Next step
Marta sends a real report by email after `make api dashboard` from the worktree (with `k8s/secrets/*.env` copied), checks it, and then it is merged. Only the new packages were added by hand to `package-lock.json`: npm 11.5.1 removes other entries when it rewrites it.

## History
