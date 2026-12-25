---
id: T-20261225-review-kanban
status: done
phase: Fase 1 (Trace, dashboard)
review: human
files:
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-25
fingerprint: bc2c04906414
sessions: 1c81ccc2-2d92-4c41-a74a-c8aa4f45424c
accepted_by: Marta
accepted_on: 2026-12-25
---
# La cola de Review como tablero kanban a pantalla completa

## Request
«no me gusta esta pantalla porque creo que deberia estar en pantalla completa (no popup) y ser mucho mas clara para que podamos saber: 1. Que queda pendiente (que tenemos que hacer) 2. Que hay ya 3. Resumen». Sobre el popup de resultados de una cola (`QueueDetailModal` + `QueueResults`).

## Clarifications
- Q: ¿Qué forma tiene la pantalla? | A: Me gustaria algo mas como tablero kanban | by: Marta
- Q: ¿Se arrastran las tarjetas o se añaden todas al dataset con un botón? | A: no puedo mandar todas con 1 boton a dataset, ni deberia poder hacer drag&drop para mover cada fila | by: Marta
- Q: ¿Vale el tablero corregido: marcar varias tarjetas de Ready y elegir dataset y respuesta esperada en una barra? | A: Okay asi me gusta mas | by: Marta
- Q: ¿Qué ve quien solo revisa? | A: Resumen sin tablero | by: Marta
- Q: ¿Dónde van el progreso por revisor, el acuerdo y los ajustes? | A: Dos paneles laterales | by: Marta
- Q: ¿Dónde van los items de un run ya revisados, que no se pueden añadir a un dataset desde aquí? | A: Columna «Reviewed» | by: Marta

## Target shape
Bocetos 172 (`ColaKanban`) y 173 (`ColaKanbanPanel`) en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

```
/e/:experimentId/annotation-queues/:queueId
Review / To be reviewed                       [Add traces] [Summary] [Settings]
[Everything | Only mine]                      3 of 12 in the dataset  ███░░░░░

To review 3      You decide 1     Ready 4          In dataset 3        Unreviewable 1
 pregunta         pregunta         ☑ pregunta       pregunta            (plegada)
 1 of 2 reviews   Disagree 5 / 2   ☐ pregunta       Golden answers v3.0

2 selected  Dataset [..]  Expected output [..]            [Clear] [Add 2 to dataset]
```

- Pulsar una tarjeta abre un panel lateral (`?item=`): conversación, respuestas de cada revisor, decisión y respuesta correcta.
- «Reviewed» solo aparece si la cola tiene items de un run ya revisados.
- Quien solo revisa ve en esa misma URL el progreso, las instrucciones, la rúbrica y el botón Review.

## Decisions
- Página con su propia ruta; desaparece el popup. «View results», «Open results» y «Details» enlazan a ella.
- Las tarjetas no se arrastran: la columna sale del estado real del item.
- Se quita «Select all ready»: se marcan una a una y se envían juntas, porque cada envío crea una versión del dataset.
- La API añade a cada item de los resultados la pregunta del usuario, para no mostrar «Trace b61d5d84». Es un campo nuevo; no rompe a nadie. Sin almacén ni migración nuevos.
- Los permisos no cambian: los resultados siguen exigiendo `queue:curate`.
- No hay ADR: es una pantalla nueva y un campo en un endpoint existente.

## Acceptance criteria
- [x] «View results», «Open results» y «Details» abren la página completa; la URL aguanta una recarga | evidence: test «opens the queue's own page from Details and from the results button»; en Chrome, `?item=` cargada directamente abre el panel
- [x] Cada conversación aparece en una sola columna, la de su estado real, y los números de las columnas suman el total | evidence: `tests/domain/queue-board.test.ts` y test «puts each conversation in the column of its real state»; en Chrome 3+1+3+2+1 = 10
- [x] La tarjeta muestra la pregunta del usuario; sin contenido guardado, el id de la traza | evidence: tests del servicio y de la página; `getTraceInputs` probado en un ClickHouse 24.3 desechable (tenant-isolation, 48 tests con `clickhouse.test.ts`)
- [x] Solo se pueden marcar las tarjetas de Ready; añadir exige elegir dataset, y al terminar pasan a In dataset | evidence: test «only lets Ready cards be ticked» y recorrido en Chrome (In dataset 2 → 3)
- [x] Resolver un desacuerdo en el panel mueve la tarjeta a Ready | evidence: test «settles a disagreement in the panel» y recorrido en Chrome (You decide 1 → 0, Ready 3 → 4)
- [x] Summary y Settings abren un panel lateral con todo lo que tenía el popup | evidence: test «keeps the summary and the settings» y capturas en Chrome
- [x] Quien solo revisa no ve tarjetas ni respuestas de otros, y la API sigue respondiendo 403 a sus resultados | evidence: test «shows people who only review…» (no se piden resultados); la ruta `results` no cambia y sigue con `requirePermission("queue:curate")` (leído en el código, no llamado con un usuario real)
- [x] Sin scroll horizontal de página a 375 px | evidence: Chrome a 375 px, `scrollWidth` 375 en tablero, con selección, panel y vista de revisor
- [x] Tests y tipos de `api/` y `dashboard/` en verde, y probado en el navegador | evidence: api 1601 tests, dashboard 1257 tests, `typecheck` de ambos y `vite build` bien; Chrome con API simulada (no con la desplegada en el clúster)

## Assumptions
- [x] La etiqueta «Waiting for Alex» del boceto pasa a «1 of 2 reviews»: las conversaciones no se asignan a una persona, las coge cualquier revisor | confirmed: Marta 2026-12-25
- [x] «Your turn» sale en las que yo puedo revisar y aún no he revisado; abre la pantalla de revisión, que sirve la siguiente de la cola (no se puede elegir cuál) | confirmed: Marta 2026-12-25
- [x] «Only mine» deja las tarjetas con algo pendiente para mí: revisar, decidir o añadir | confirmed: Marta 2026-12-25
- [x] Unreviewable empieza plegada y se abre al pulsarla | confirmed: Marta 2026-12-25
- [x] Una conversación que ya está en un dataset no se puede marcar otra vez desde el tablero | confirmed: Marta 2026-12-25
- [x] Si a una conversación le faltan revisiones se queda en To review, aunque ya haya desacuerdo o su traza esté en un dataset por otra vía | confirmed: Marta 2026-12-25
- [x] En el panel hay una sola respuesta correcta por conversación y un solo botón de guardar (antes, una por criterio); el valor acordado viene ya elegido | confirmed: Marta 2026-12-25
- [x] No se puede decidir sobre una conversación a la que le faltan revisiones (el popup lo permitía) | confirmed: Marta 2026-12-25
- [x] La tarjeta enseña un solo criterio (el que está en desacuerdo o el primero); el resto se ve al abrirla | confirmed: Marta 2026-12-25

## Next step
Marta prueba la rama en su entorno, confirma los supuestos (`/confirm`) y acepta (`/accept`). Después, fusionar a main.

Fuera de esta tarea: `dashboard/tests/ui/alerts-page.test.ts` («deleting asks for confirmation…») falla a veces, también en main.

## History
