---
id: T-20261224-menu-items-overlap
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/Menu.vue
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 185eeb8e15aa
sessions: d4bb6900-d825-41b0-ad2c-9473919940f3
accepted_by: Marta
accepted_on: 2026-12-24
---
# Los avisos de la campana se montan unos sobre otros

## Request
«mira que mal se ve la campana» (captura con 21 avisos superpuestos).

## Clarifications
- none: es un fallo visual con una sola causa; no cambia comportamiento, estructura ni diseño.

## Target shape
Los elementos de un menú conservan su altura y el menú hace scroll.
`Menu.vue`: `.mt-menu.martia-menu > * { flex-shrink: 0; }`

## Decisions
- Se arregla en `Menu.vue` y no solo en la campana: el panel es una columna flex con `max-height`, así que cualquier menú largo puede fallar igual.

## Acceptance criteria
- [x] Con 20 avisos o más, ningún elemento de la campana se superpone y la lista hace scroll | evidence: Chrome sin ventana con el CSS compilado y 22 elementos en una página de prueba: 0 aplastados, con scroll; typecheck, 1221 tests y build en verde. No probado en Safari ni con datos reales

## Assumptions
- none

## Next step
Aprobar y aplicar la línea en `Menu.vue`.

## History
