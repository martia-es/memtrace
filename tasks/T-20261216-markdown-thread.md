---
id: T-20261216-markdown-thread
status: done
phase: F8 Operación en producción
review: human
files:
  - dashboard/src/domain/markdown.ts
  - dashboard/src/ui/components/MarkdownText.vue
  - dashboard/src/ui/components/MarkdownInline.vue
  - dashboard/src/ui/components/ConversationThread.vue
  - dashboard/tests/domain/markdown.test.ts
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 4afd8cc47cae
sessions: 12c0573d-8063-41d0-b926-868587e4dfe8
accepted_by: Marta
accepted_on: 2026-12-16
---
# Markdown y HTML en la conversación

## Request
"quiero que se renderice bien el markdown y html": en la vista previa de Conversations los mensajes
del asistente muestran `**negrita**`, `` `código` `` y listas como texto plano.

## Clarifications
- Q: ¿Ampliar el parser Markdown existente o usar marked + DOMPurify? | A: Ampliar el existente | by: Marta
- Q: ¿Qué hacer con el HTML en los mensajes? | A: Subconjunto seguro (solo etiquetas inofensivas como nodos de Vue, sin scripts/estilos/atributos) | by: Marta
- Q: ¿Dónde se aplica? | A: Mensajes del asistente y del usuario | by: Marta

## Target shape
`ConversationThread.vue`: en los turnos user, assistant y answer, `<p>{{ turn.text }}</p>` pasa a
`<MarkdownText :source="turn.text" />`. `markdown.ts` (sin HTML, sin v-html) añade:
- inline: `` `código` ``, `<b> <strong> <i> <em> <code> <br>`
- bloques: ``` cercados, citas `>`, tablas `| a | b |`, `<ul> <ol> <li> <p>` básicos
- cualquier otra etiqueta o atributo se muestra como texto literal.

## Decisions
- Ampliar `parseMarkdown` y `MarkdownText` existentes, sin dependencias (clarificación 1).
- HTML solo como lista blanca de etiquetas sin atributos, mapeada a nodos de Vue (clarificación 2).
- Se usa también en mensajes del usuario (clarificación 3).

## Acceptance criteria
- [x] El mensaje de la captura (negrita, `código`, listas numeradas) se ve formateado | evidence: test de montaje de ConversationThread en tests/domain/markdown.test.ts (strong, li code, ol li) OK; la comprobación visual queda en el plan de pruebas
- [x] `<script>`, `<img onerror>` y similares salen como texto, nunca se ejecutan | evidence: tests/domain/markdown.test.ts, "deja como texto lo que no es seguro"; no se usa v-html
- [x] Tests del parser para código, bloques, tablas y HTML; typecheck y tests del dashboard pasan | evidence: `npm run typecheck` sin errores; `npm test` 120 ficheros, 1098 tests OK

## Assumptions
- [x] Los encabezados `#` mantienen su tamaño actual de informes | confirmed: Marta 2026-12-16
- [x] Las tablas se pintan con estilos propios mínimos (el componente de tabla de martia no encaja con texto en línea) | confirmed: Marta 2026-12-16
- [x] Añadido `breaks` a `MarkdownText`/`parseMarkdown`: en el chat un salto de línea se conserva; en informes sigue uniéndose con espacio | confirmed: Marta 2026-12-16
- [x] `docs-site/` no se toca: es un detalle del dashboard sin impacto para quien usa la librería | confirmed: Marta 2026-12-16

## Next step
Validar visualmente en Conversations; después `/confirm`, `/accept` y merge.

## History
