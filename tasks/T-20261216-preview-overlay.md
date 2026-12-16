---
id: T-20261216-preview-overlay
status: done
phase: F8 Operación en producción
files:
  - dashboard/src/ui/components/ConversationPreview.vue
  - dashboard/src/ui/pages/ConversationsPage.vue
  - docs/ui-conventions.md
  - dashboard/tests/ui/pages-and-components.test.ts
  - dashboard/tests/ui/components/ConversationPreview.test.ts
approved_by: Marta
approved_on: 2026-12-16
fingerprint: ec6c3802f518
sessions: 79f8e9a1-250f-47c0-914e-184f99dfb956
accepted_by: Marta
accepted_on: 2026-12-16
---
# Vista previa de Conversations como overlay a toda altura

## Request
"cuando se abre esta pestaña de la derecha quiero que se haga como aquí (LangSmith): superponiéndose
y ocupando el 100% de la altura de la página".

## Clarifications
- Q: ¿Con o sin fondo oscuro detrás del panel? | A: Con fondo oscuro | by: Marta
- Q: ¿Mantener el redimensionado arrastrando el borde izquierdo? | A: Sí, mantenerlo | by: Marta

## Target shape
Antes: el panel ocupa espacio a la derecha de la tabla, dentro del contenido de la página.
Después: al abrir una fila, el panel se superpone (posición fija, derecha, de arriba a abajo de la
ventana) con fondo oscuro detrás. Clic en el fondo, Esc o ✕ lo cierran. Mantiene «Open full view»,
las acciones y el ancho arrastrable (recordado). La tabla ocupa todo el ancho cuando no hay panel.

## Decisions
- Solo `ConversationPreview` (único uso) y su montaje en `ConversationsPage`; sin componentes nuevos (fondo y panel con tokens existentes, como `SideDrawer`).
- Cambio solo de UI, sin API ni contrato.

## Acceptance criteria
- [x] Al abrir una fila el panel se superpone a toda la altura de la ventana, con fondo oscuro | evidence: `position: fixed; top/bottom: 0` + backdrop; tests de la página en verde
- [x] Clic en el fondo, Esc y ✕ cierran el panel | evidence: backdrop `@click`, listener de Escape; ✕ cubierto por test
- [x] El redimensionado por el borde izquierdo sigue funcionando | evidence: tests de resizing de ConversationPreview pasan
- [x] `npm run typecheck`, `npm test` y `npm run build` del dashboard pasan | evidence: 1099/1099 tests, typecheck y build OK

## Assumptions
- [x] Los tests de la página stubean `teleport` solo para ConversationsPage (los demás usan `document.body`) | confirmed: Marta 2026-12-16
- [x] Los modales abiertos desde el panel (anotar, cola, dataset) quedan por encima del panel | confirmed: Marta 2026-12-16

## Next step
Validar visualmente en Conversations; después `/confirm`, `/accept` y merge.

## History
