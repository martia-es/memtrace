---
id: T-20261224-alerts-table-white
status: done
phase: "Fase 1.95: Monitorización activa"
files:
  - dashboard/src/ui/pages/AlertsPage.vue
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 3d929fc14c7f
sessions: 5fd88090-ea4c-49d7-9926-1cc44c1b95a0
accepted_by: Marta
accepted_on: 2026-12-24
---
# Fondo blanco en la tabla de alertas

## Request
"el fondo de la tabla debe ser blanco" (captura de Alerts).

## Clarifications
- none: el pedido ya fija el resultado; un archivo, solo color, sin alternativas de comportamiento ni contrato.

## Target shape
La tabla de Alerts & budget tiene fondo `var(--mt-card)` (blanco) sobre el fondo gris de la página.
Las filas de grupo (Firing, Healthy, Paused) conservan su tinte.

## Decisions
- Solo se cambia la tabla de Alerts, no `DataTable` para todo el dashboard.

## Acceptance criteria
- [x] En el navegador, las filas de alertas se ven sobre blanco | evidence: desplegado con `make dashboard`; Marta lanzó `/accept` tras pedirle revisarlo en http://localhost:8080 (yo no pude mirarlo: Chrome no respondió); `npm run typecheck` sin errores y `npx vitest run Alerts` 48/48

## Assumptions
- [x] Las filas de grupo mantienen su tinte suave para separar estados | confirmed: Marta 2026-12-24

## Next step
Aceptación de Marta y fusión a main.

## History
