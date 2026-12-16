---
id: T-20261216-drawer-animation
status: done
phase: F8 Operación en producción
files:
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/tests/ui/components/ThreadDrawer.test.ts
  - dashboard/tests/ui/pages-and-components.test.ts
sessions: 8642e551-a6f1-4ed6-8bb6-da8b289d154c
approved_by: Marta
approved_on: 2026-12-16
fingerprint: c0f904d644d0
accepted_by: Marta
accepted_on: 2026-12-16
---
# Animar apertura y cierre del panel de conversación

## Request
"Cuando se abra y cierre este panel (drawer de conversación) quiero que sea con animación, no que aparezca y desaparezca de repente".

## Clarifications
- Q: ¿Cómo debe cerrarse el panel con animación? | A: Deslizar hacia la derecha (como entra; el fondo se desvanece en ~200 ms) | by: Marta
- Q: ¿Qué hacer si el sistema tiene activado "reducir movimiento"? | A: Sin animación (abre y cierra al instante) | by: Marta

## Target shape
Al abrir: el panel se desliza desde la derecha y el fondo oscuro hace fundido. Al cerrar (✕, fondo o Esc): se desliza hacia fuera y el fondo se desvanece (~200 ms); después se emite `close`. Con `prefers-reduced-motion` no hay animación y se cierra al instante.

## Decisions
- Cierre animado dentro de `ThreadDrawer` (estado `closing`, espera a que acabe la animación y luego `emit('close')`), sin tocar la página. Es lo más simple y no cambia el contrato del componente.

## Acceptance criteria
- [x] Abrir desliza el panel y funde el fondo | evidence: keyframes drawer-in/backdrop-in en ThreadDrawer.vue (revisión visual pendiente)
- [x] Cerrar con ✕, fondo y Esc anima antes de desaparecer | evidence: test ThreadDrawer closing (clase closing, close a los 200 ms)
- [x] Con reduced-motion cierra al instante | evidence: requestClose emite sin espera si matchMedia reduce; CSS animation none
- [x] Tests de dashboard pasan | evidence: npm test 1098/1099; el fallo es CustomChartsPanel, intermitente (pasa solo y sin mis cambios); typecheck OK

## Assumptions
- [x] Al cambiar de conversación en la lista el panel se remonta (ya ocurre por `:key`) y se desliza de nuevo | confirmed: Marta 2026-12-16

## Next step
Aprobar y construir.

## History
