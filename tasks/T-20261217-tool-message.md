---
id: T-20261217-tool-message
status: done
phase: F8 Operación en producción
files:
  - dashboard/src/domain/span-io.ts
  - dashboard/src/domain/structured-view.ts
  - dashboard/src/ui/components/MessageBlock.vue
  - dashboard/src/ui/components/IoPanel.vue
  - dashboard/tests/domain/
  - dashboard/tests/ui/
approved_by: Marta
approved_on: 2026-12-17
fingerprint: b89d98a56e0c
sessions: 327b74a2-c27e-473f-b225-9dc2bdbb3cda
accepted_by: Marta
accepted_on: 2026-12-17
---
# Mensaje Tool del Input del LLM: con nombre y como tabla

## Request
"Fíjate aquí cómo se ve la respuesta de la Tool. Debe verse con su nombre (no solo "tool") y además
el output debe aparecer como ya se ve en el detalle de una tool."

## Clarifications
- Q: El mensaje Tool llega como `{'order_id': 'A-1005', 'estado': 'enviado'}` (estilo Python, no JSON); ¿cómo lo convierto a filas? | A: Como ya se hace para la tool en la segunda captura | by: Marta
- Q: ¿De dónde saco el nombre de la tool? | A: Del propio mensaje, si no, de la llamada (Recommended) | by: Marta
- Q: ¿Cómo se ve la cabecera del mensaje Tool? | A: 'Tool' + chip con el nombre (Recommended) | by: Marta

## Target shape
Input de un span LLM, mensaje Tool (hoy: `Tool` + texto `{'order_id': 'A-1005', ...}`):
```
🔧 Tool  [consultar_pedido]
   order_id   A-1005
   estado     enviado
```
Mismo componente de filas (`StructuredData`) que el Output de una tool. El nombre sale del campo
`name` del mensaje; si falta, de la llamada anterior del asistente con el mismo `tool_call_id`;
si no hay ninguno, solo `Tool`. Solo dashboard: sin cambios en SDK ni en datos guardados.

## Decisions
- El dashboard interpreta también el formato Python (comillas simples, `None/True/False`) además de JSON (clarificación 1).
- Cabecera: "Tool" + chip con el nombre (clarificación 3); el nombre se resuelve como en la clarificación 2.

## Acceptance criteria
- [x] El mensaje Tool del Input del LLM muestra chip con el nombre de la tool | evidence: tests "spanIo tool message name" (nombre propio, por tool_call_id, sin nombre) pasan; chip `data-testid="tool-name"` en MessageBlock; sin comprobar en navegador (lo valida Marta)
- [x] Su contenido (JSON o formato Python) se ve como filas clave/valor; si no es un objeto, sigue como texto | evidence: tests de structured-view con dict Python y texto plano pasan; IoPanel pasa `rows` a MessageBlock
- [x] `npm run typecheck` y `npm test` pasan en `dashboard/` | evidence: typecheck sin errores; vitest 1106/1106

## Assumptions
- [x] "Como ya se hace" = mismas filas que el Output de la tool, aplicadas en el dashboard (no se cambia el SDK) | confirmed: Marta 2026-12-17
- [x] Sin cambio en docs-site (no cambia nada que el usuario configure) | confirmed: Marta 2026-12-17

## Next step
Marta valida en el navegador y ejecuta `/confirm` y `/accept T-20261217-tool-message`.

## History
