---
id: T-20261218-modal-centered
status: in_progress
phase: Dashboard UX
files:
  - dashboard/src/ui/components/Modal.vue
approved_by: Marta
approved_on: 2026-12-18
fingerprint: d58362ecf074
sessions: 0b729ca3-af94-4a2a-8b7f-72aeb3ee3552
---
# Settings modal is not centered horizontally

## Request
Marta, con una captura del modal de Settings: "no está centrado". El modal aparece pegado a la izquierda (a 16 px del borde) en vez de en el centro de la pantalla; en vertical sí está centrado.

## Clarifications
- none: un solo fichero, solo CSS, sin cambio de comportamiento, estructura ni contrato, y la única forma razonable de verlo es «centrado» (lo pide la captura).

## Target shape
`Modal.vue` fija la columna del fondo para que ocupe todo el ancho y el recuadro quede centrado, sea cual sea su contenido:

```css
/* antes: el fondo es `display: grid; place-items: center` con columna implícita (auto) */
.modal-backdrop { grid-template-columns: minmax(0, 1fr); }
```

Todos los modales (estrechos, `medium`, `wide`, `full`) siguen igual de anchos; solo cambia que la columna no depende del contenido.

## Decisions
- Se arregla en el `Modal` compartido y no solo para Settings: la causa probable (columna implícita dimensionada por el contenido) afecta a cualquier modal con contenido ancho. Es una suposición mía, sin comprobar en navegador.

## Acceptance criteria
- [ ] El modal de Settings aparece centrado en horizontal en el navegador | evidence: pendiente de Marta; no se pudo abrir el navegador (extensión de Chrome sin conexión). La regla llega al CSS compilado: `.modal-backdrop[data-v-…]{grid-template-columns:minmax(0,1fr)}`
- [ ] Un modal estrecho (p. ej. «New experiment») y uno `wide` siguen centrados | evidence: pendiente de Marta, mismo motivo
- [x] `npm run typecheck` y `npm test` en `dashboard/` pasan | evidence: typecheck limpio; 128 ficheros, 1151 tests

## Assumptions
- [ ] La causa es la columna implícita del fondo; si tras el cambio sigue descentrado, se investiga con el navegador

## Next step
Marta redespliega (`make dashboard`), comprueba que Settings sale centrado, y da `/confirm` y `/accept`.

## History
- 2026-12-18: definida a partir de la captura de Marta.
