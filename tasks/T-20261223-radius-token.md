---
id: T-20261223-radius-token
status: done
phase: Dashboard UX
files:
  - dashboard/src/styles/app.css
approved_by: Marta
approved_on: 2026-12-23
fingerprint: ec3bc044f190
sessions: cd5892c9-e193-41b3-99c5-5f94f668beee
accepted_by: Marta
accepted_on: 2026-12-23
---
# Bordes redondeados en las cajas con esquinas cuadradas

## Request
"Las cards que hay dentro de Errors, Response time y cost son con borde cuadrado, no sigue la estética del resto de la página."

## Clarifications
- none: un solo fichero; se define el token `--mt-radius` que ya se usa y no existe, sin alternativas de diseño.

## Target shape
En `dashboard/src/styles/app.css`: `--mt-radius: var(--mt-radius-lg);` (8px, como las tarjetas).

## Decisions
- Alias del token en vez de cambiar cada componente: arregla también las otras cajas que usan `var(--mt-radius)`.

## Acceptance criteria
- [x] Las tres cajas de objetivos se ven con esquinas de 8px | evidence: `npm run build` correcto y el CSS generado incluye `--mt-radius:var(--mt-radius-lg)`, la variable que usan esas cajas; comprobación visual pendiente de Marta al aceptar

## Assumptions
- none

## Next step
Aprobar y aplicar.

## History
