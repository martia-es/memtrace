---
id: T-20261216-preview-blank
status: done
phase: F8 Operación en producción
files:
  - dashboard/src/ui/components/ConversationPreview.vue
  - dashboard/src/ui/components/MarkdownText.vue
  - dashboard/tests/ui/components/ConversationPreview.test.ts
approved_by: Marta
approved_on: 2026-12-16
fingerprint: a6aa5014d8cd
sessions: 615d039e-19c7-443f-b5a3-e175f5141aa7
accepted_by: Marta
accepted_on: 2026-12-16
---
# Mensajes en blanco en el panel de Conversations

## Request
"Ahora se ha perdido todo!" (captura: el panel de vista previa muestra USER y ASSISTANT sin texto ni burbuja, solo las timelines).

## Clarifications
- Q: ¿Qué falla? | A: ya en la petición: tras T-20261216-preview-markdown el panel no muestra el texto de los mensajes | by: Marta
- Q: ¿Cómo se arregla? | A: sin decisión de diseño: es una regresión del merge con preview-overlay; se restaura lo que había | by: Marta

## Target shape
Los mensajes vuelven a verse en burbuja (user a la derecha, assistant con fondo teñido) y renderizados como Markdown. Sin cambios de API.

## Decisions
- Causa real (reproducida en Chrome con la compilación de producción): `MarkdownText` pone la clase `md` en su raíz y Quasar define `.md { display: none !important }` para ventanas que no son de tamaño "md" (p. ej. 1900 px de ancho: `display: none`, alto 0). Afecta a todo lo que usa `MarkdownText` (panel, ConversationThread, informes), no solo al panel.
- Arreglo: renombrar la clase raíz de `MarkdownText` de `md` a `markdown` (y sus selectores). Fichero añadido a `files`.
- Aprovechar para corregir el selector `.bubble.assistant p` que quedó sin actualizar en el panel (el fondo teñido del asistente no se aplicaba a `.text`).

## Acceptance criteria
- [x] A 900, 1300, 1900 y 2600 px de ancho, el panel muestra el texto de usuario y asistente (no `display: none`) | evidence: Chrome headless con compilación de producción: `block/40` en los cuatro anchos
- [x] La burbuja del asistente vuelve a tener fondo teñido | evidence: Chrome, fondo rgb(230, 248, 247) frente al blanco del usuario
- [x] Un test comprueba que la raíz de `MarkdownText` no usa una clase de Quasar (`md`, `lg`, `xl`…) | evidence: ConversationPreview.test.ts pasa
- [x] `npm run typecheck` y `npm test` pasan | evidence: typecheck limpio, 1100 tests pasan

## Assumptions
- [x] El test de T-20261216-preview-markdown no stubeaba el Teleport del overlay y quedó roto tras el merge; lo arreglé aquí (stub de `teleport`) | confirmed: Marta 2026-12-16

## Next step
Validar con `make dashboard` y recarga forzada; después `/confirm`, `/accept` y merge.

## History
- 2026-12-16 creada.
- 2026-12-16 causa encontrada (clase `md` de Quasar); alcance ampliado a MarkdownText.vue, vuelve a definición.
