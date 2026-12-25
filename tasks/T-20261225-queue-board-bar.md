---
id: T-20261225-queue-board-bar
status: done
phase: review queues (ADR-050)
depends_on: T-20261225-queue-conversation-copy
files:
  - api/src/application/annotation-queue-service.ts
  - api/src/adapters/inbound/http/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs-site/platform/
  - docs/adrs/storage/adr-084-data-protection-retention-masking-audit-and-export.md
approved_by: Marta
approved_on: 2026-12-25
fingerprint: 85c08ab37739
sessions: cc03525e-d05c-49f6-a969-2848037e3201
accepted_by: Marta
accepted_on: 2026-12-25
---
# Barra de selección abajo del todo y borrado automático de las caducadas

## Request
"el panel deberia aparecer fijado abajo del todo. Si estan expired tendria que poder borrarlas" ·
"quiero que de forma automatica se pueda detectar si hay algo caducado que no aparezca, que se borre automaticamente"

## Clarifications
- Q: ¿Dónde quieres el botón para borrar las caducadas? | A: "En tarjeta y barra (Recommended)" (sustituida por la respuesta siguiente) | by: Marta
- Q: ¿Borramos solas al abrir la cola las caducadas sin copia, sabiendo que no se puede deshacer, se pierde su decisión final y las puntuaciones de los revisores se conservan? | A: "Sí, borrar solas (Recommended)": sustituye a los botones para borrar caducadas; la barra queda fijada abajo igualmente | by: Marta

## Target shape
```
Antes:   Ready 2  [Expired conversation · Oct 10] [Expired conversation · Oct 10]
Después: Ready 0  (se borran solas al abrir la cola)

              (espacio libre)
--------------- pegada al borde inferior de la ventana ---------------
2 selected  Dataset [..]  Expected output [..]      Clear  Add 2 to dataset
```

## Decisions
- El API borra, al leer los resultados de una cola, los items de traza sin copia cuya traza ya no existe.
- Si la consulta de trazas falla, no se borra nada.
- Desaparecen el título «Conversación caducada» y el campo `expired`, que ya no pueden verse.

## Acceptance criteria
- [x] Al abrir la cola, los items caducados sin copia ya no están y los contadores cuadran | evidence: api test 'drops the ones already gone'; npm test api 1607 ok
- [x] Las puntuaciones de los revisores siguen guardadas | evidence: deleteItem solo borra filas de PostgreSQL; las etiquetas están en ClickHouse, no se tocan
- [x] Un fallo al leer las trazas no borra ningún item | evidence: api test 'deletes nothing when the traces cannot be read'
- [x] Un item con copia nunca se borra solo | evidence: api test 'never drops an item that has its copy'
- [x] La barra queda en el borde inferior de la ventana aunque el tablero tenga pocas tarjetas | evidence: CSS (página a altura completa + sticky); dashboard 1264 tests ok; falta comprobarlo en pantalla (Marta)

## Assumptions
- [x] Se borran al abrir la cola, sin tarea programada ni aviso en pantalla | confirmed: Marta 2026-12-25
- [x] El botón «Remove from queue» del panel se mantiene | confirmed: Marta 2026-12-25

## Next step
Desplegado en local. Falta la prueba de Marta, /confirm, /accept y fusionar.

## History
