---
id: T-20261216-preview-markdown
status: done
phase: F8 Operación en producción
depends_on: T-20261216-preview-overlay
files:
  - dashboard/src/ui/components/ConversationPreview.vue
  - dashboard/tests/ui/components/ConversationPreview.test.ts
approved_by: Marta
approved_on: 2026-12-16
fingerprint: cabe129303c4
sessions: 615d039e-19c7-443f-b5a3-e175f5141aa7
accepted_by: Marta
accepted_on: 2026-12-16
---
# Markdown en el panel de Conversations

## Request
"Fíjate en esta conversación, está en markdown pero no se está renderizando bien, ya lo habíamos resuelto se supone."

## Clarifications
- Q: ¿Qué falla? | A: ya en la petición: en Conversations los mensajes salen con `**negrita**`, backticks y guiones literales | by: Marta
- Q: ¿Cómo se arregla? | A: igual que T-20261216-markdown-thread, con el componente MarkdownText existente (regla de CLAUDE.md: no crear elementos propios) | by: Marta
- Q: ¿Conflicto con otras tareas? | A: sí, T-20261216-preview-overlay modifica el mismo fichero (sin commitear); se hace después de ella | by: Marta

## Target shape
En `ConversationPreview.vue`, `<p>{{ m.text }}</p>` pasa a `<MarkdownText breaks :source="m.text" />`, con el mismo aspecto de burbuja. Sin cambios de API.

## Decisions
- Reutilizar `MarkdownText` con `breaks`, como `ConversationThread` (el arreglo anterior solo cubrió ese componente).
- Se implementa sobre main una vez mergeada preview-overlay, para no chocar.

## Acceptance criteria
- [x] En Conversations, `**T-0002**`, `` `hola.txt` `` y las listas se ven renderizados | evidence: test nuevo en ConversationPreview.test.ts (strong, code y 2 li) pasa
- [x] `npm run typecheck` y `npm test` en dashboard pasan | evidence: typecheck limpio, 1099 tests pasan

## Assumptions
- [x] Se quitó el `white-space: pre-wrap` del texto; los saltos de línea los conserva `breaks` de MarkdownText | confirmed: Marta 2026-12-16

## Next step
Validar en el navegador tras `make dashboard`; después `/confirm`, `/accept` y merge. Posible conflicto menor con preview-overlay (mismo fichero).

## History
- 2026-12-16 creada.
