---
id: T-20261229-tour-dimmed
status: done
phase: Dashboard (tour de bienvenida)
files:
  - dashboard/src/ui/components/TourGuide.vue
approved_by: agent:reviewer
approved_on: 2026-12-29
fingerprint: 31b61bbc78ee
sessions: 3e45a669-eacb-4d7a-9206-b6c620b9ff96
accepted_by: agent:reviewer
accepted_on: 2026-12-29
---
# El globo del tour se ve oscurecido

## Request
Marta, con captura del paso 2 del tour: «se ve mal».

## Clarifications
- none: es un fallo visual reproducido, con una sola solución y en un solo fichero.

## Target shape
El globo se ve blanco y nítido; solo la página de detrás queda oscurecida.

## Decisions
- La causa es que la clase `dimmed` choca con la clase global `.dimmed` de Quasar (su `::after` pinta rgba(0,0,0,.4) encima de todo). Se renombra a `tour-dim`.

## Acceptance criteria
- [x] En el tour, el globo se ve blanco y la página solo se oscurece una vez | evidence: en localhost:8080, paso 2, aplicando la nueva clase al DOM del tour (imagen sin redesplegar): globo blanco, fondo oscurecido una vez
- [x] `npm run typecheck` y `npm test` del dashboard pasan | evidence: typecheck sin errores; 147 ficheros, 1269 tests en verde

## Assumptions
- none

## Next step
Renombrar la clase.

## History
- 2026-12-29 reviewer: definición aprobada. Causa comprobada en `quasar/dist/quasar.css` (`.dimmed:after`, líneas 11950-11961) contra `class="tour" :class="{ dimmed }"` de `TourGuide.vue`; un solo fichero y tarea trivial. En verificación: comprobar en navegador el paso 2 y la parada `connect`.
- 2026-12-29 reviewer: verificación aprobada. En copia aparte: typecheck sin errores, 1269 tests en 147 ficheros en verde y build correcto. En Chrome headless, con un arnés que monta `TourGuide` con los estilos reales (la app completa pide login): antes `::after` rgba(0,0,0,.4) sobre el globo; después ninguno en paso 2, ventana estrecha y `connect` (sin oscurecer). No probado en el localhost:8080 redesplegado.
