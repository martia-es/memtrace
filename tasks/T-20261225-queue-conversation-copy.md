---
id: T-20261225-queue-conversation-copy
status: done
phase: review queues (ADR-039, ADR-050)
review: human
files:
  - migrations/postgres/069_queue_item_conversation.sql
  - api/src/domain/
  - api/src/application/
  - api/src/adapters/
  - api/src/dependency-container.ts
  - api/test/
  - dashboard/src/
  - dashboard/test/
  - docs/adrs/storage/adr-084-data-protection-retention-masking-audit-and-export.md
  - docs/adrs/README.md
  - docs-site/
  - kustomization.yaml
  - deploy/helm/memtrace/migrations/postgres/
approved_by: Marta
approved_on: 2026-12-25
fingerprint: 1cb239a9f640
sessions: cc03525e-d05c-49f6-a969-2848037e3201
accepted_by: Marta
accepted_on: 2026-12-25
---
# La cola de revisión guarda su copia de la conversación

## Request
"no deberia verse 'trace' + un id que nadie entiende y mira que pasa cuando intento abrirlo" ·
"si por favor, si esta en la cola lo necesitamos"

## Clarifications
- Q: ¿Copiamos la pregunta y las respuestas al añadir una traza a una cola, sabiendo que ese texto queda guardado más allá de la retención (30 días)? | A: "si por favor, si esta en al cola lo necesitamos" | by: Marta
- Q: Las 2 tarjetas que ya no tienen conversación, ¿cómo se muestran? | A: "Aviso de caducada (Recommended)": título «Conversación caducada · 10 oct», conservan la puntuación y se pueden quitar de la cola | by: Marta

## Target shape
- La migración 069 se registra en `kustomization.yaml` (desarrollo) y en el chart de Helm (producción).
- Tarjeta: título = la pregunta del usuario. Nunca "Trace b61d5d84".
- Panel y pantalla de revisión: la conversación (usuario y agente) se ve aunque la traza haya caducado; sin enlace "Open trace" en ese caso.
- Sin copia ni traza: «Conversación caducada · 10 oct» y en el panel un aviso claro, sin botón Retry.
- "Add to dataset" funciona con una traza caducada usando la copia.

## Decisions
- La copia vive en PostgreSQL, en el item de la cola, y la escribe el API al añadir (el dashboard solo habla con la API).
- Se amplía ADR-084: la copia de una cola no caduca con la retención de trazas.

## Acceptance criteria
- [x] Al añadir una traza a una cola se guarda su conversación | evidence: api test queue-conversation-copy + 21/21 integración en Postgres desechable
- [x] Borrada la traza, la tarjeta, el panel, la revisión y el paso a dataset siguen funcionando | evidence: api test 'copies on add and still answers once the trace is gone' (tarjeta/copia). Panel, revisión y paso a dataset: solo typecheck; pendiente de prueba manual
- [x] Un item sin copia ni traza muestra «Conversación caducada» y la fecha, conserva la puntuación y se puede quitar | evidence: dashboard test 'titles an expired conversation...'; api test 'removes an item with its copy'. Panel: pendiente de prueba manual
- [x] Ningún título muestra el id de una traza | evidence: dashboard test 'never shows a trace id as the title'

## Assumptions
- [x] La copia incluye mensajes de usuario y agente; no el system prompt ni los datos de herramientas | confirmed: Marta 2026-12-25
- [x] La copia ya sale enmascarada (la traza lo está) y se borra al quitar el item, la cola o el experimento; no hay otro plazo de caducidad | confirmed: Marta 2026-12-25
- [x] Los items ya existentes con traza viva se copian la primera vez que se leen | confirmed: Marta 2026-12-25
- [x] Los items de runs de datasets quedan fuera | confirmed: Marta 2026-12-25
- [x] Si no hay forma de quitar un item de una cola, se añade | confirmed: Marta 2026-12-25

- [x] La copia caducada para dataset es la conversación (sin system prompt) y la respuesta es el último mensaje del agente | confirmed: Marta 2026-12-25
- [x] Abrir una copia se audita como `trace.view` | confirmed: Marta 2026-12-25

## Next step
Desplegado en el clúster local (api 1605 tests, dashboard 1265). Falta la prueba manual de Marta, /confirm y /accept, y fusionar.

## History
