---
id: T-20261215-split-security
status: done
phase: Seguridad de los agentes observados (roadmap)
review: human
files:
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/router.ts
  - dashboard/src/ui/pages/AgentSecurityPage.vue
  - dashboard/src/ui/pages/RedTeamPage.vue
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/tests/
  - docs-site/platform/agent-security.md
  - docs/ui-conventions.md
  - docs/roadmap.md
approved_by: Marta
approved_on: 2026-12-15
fingerprint: ac80154415e2
sessions: a15e70f4-669e-4478-8bbb-33a04c77c934
accepted_by: Marta
accepted_on: 2026-12-15
---
# Dividir Security en «Security monitor» (Watch) y «Red team» (Evaluations)

## Request
"En la sección de Watch vamos a tener una pantalla que va a tener solo el Detections per Day. Luego otra pantalla dentro de Improve, en Evaluations, que sea la parte del Red Team."

## Clarifications
- Q: ¿Partimos Security en dos pantallas (detecciones en Watch, red team en Evaluations)? | A: Sí, partir las dos partes | by: Marta
- Q: ¿Nombre de la pantalla de Watch? | A: «Security monitor» (descartó «Detections» porque no se entiende) | by: Marta
- Q: ¿Nombre de la pantalla de Evaluations? | A: «Red team» | by: Marta
- Q: ¿Enlace pequeño de cada pantalla a la otra? | A: propuesto en el chat y aceptado con «sii» | by: Marta
- Q: ¿Propuesta en artifact? | A: No, explicarlo por texto | by: Marta

## Target shape
Menú:
- Watch: Alerts, **Security monitor** (KPIs, gráfico de eventos por día, tablas por detector y categoría)
- Improve › Evaluations: Datasets, Runs, Trends, **Red team** (tarjeta de runs con tasa de éxito)

Cada pantalla lleva un enlace pequeño a la otra. Mismo endpoint `assistant/security` y mismos permisos (`assistant:manage` o `governance:read`).

## Decisions
- Un solo endpoint, dos páginas que usan cada una su parte (la API no cambia).
- Sin ADR: es navegación, no una decisión de arquitectura.

## Acceptance criteria
- [x] «Security monitor» aparece en Watch y solo muestra detecciones | evidence: agent-security-page.test.ts y responsive-menu.test.ts pasan
- [x] «Red team» aparece en Evaluations y solo muestra los runs | evidence: red-team-page.test.ts y responsive-menu.test.ts pasan
- [x] Los enlaces entre ambas funcionan y los permisos se mantienen | evidence: tests link-redteam / link-monitor; securityOnly oculta Red team sin permiso
- [x] typecheck, tests y build del dashboard pasan | evidence: vue-tsc ok, 1073 tests ok, vite build ok
- [x] docs-site, ui-conventions y roadmap actualizados | evidence: check-md-links.py OK

## Assumptions
- [x] La ruta antigua `security` se queda para Security monitor; la nueva es `red-team` | confirmed: Marta 2026-12-15
- [x] Los textos es/en se reparten desde las claves `securityPage.*` | confirmed: Marta 2026-12-15

## Next step
Esperar la validación de Marta (`/confirm` y `/accept`) y fusionar a main.

## History
