---
id: T-20261214-blocked-conversation-view
status: done
phase: observability UI
files:
  - dashboard/src/domain/span-io.ts
  - dashboard/src/domain/review-thread.ts
  - dashboard/tests/domain/span-io.test.ts
  - dashboard/tests/domain/review-thread.test.ts
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 7752814222fa
sessions: dcf3c2bf-45de-42d5-8775-990dedabe8ea
accepted_by: Marta
accepted_on: 2026-12-14
---
# La conversación de un mensaje bloqueado se lee bien

## Request
"fijate aqui que la conversacion no se ve bien" (captura de una traza bloqueada por PII).

## Clarifications
- Q: El mensaje del usuario sale como ASSISTANT y la negativa sale dos veces (el span guarda {message, reply} como entrada). ¿Lo arreglo así en el dashboard? | A: Sí, así (Recomendado) | by: Marta

## Target shape
USER «Mi correo es [EMAIL]» (derecha) → pasos «Blocked the message» → una sola respuesta del asistente.
Funciona con las trazas ya guardadas.

## Decisions
- Solo dashboard; weather_assistant no cambia (clarificación 1).

## Acceptance criteria
- [x] Con entrada {message, reply} y la misma respuesta en la salida: un turno de usuario y una sola respuesta | evidence: test nuevo en tests/domain/review-thread.test.ts, pasa
- [x] `npm run typecheck` y `npm test` en dashboard pasan | evidence: typecheck y build OK; 1052 de 1053 tests. El que falla (report-view, borrar desde la tarjeta) falla igual en main (fca0a07), ajeno a este cambio

## Assumptions
- [x] La clave `message` de una entrada plana se trata como mensaje del usuario | confirmed: Marta 2026-12-14
- [x] Una respuesta idéntica a la inmediatamente anterior no se repite | confirmed: Marta 2026-12-14

## Next step
Validación de Marta en http://localhost:8080 (dashboard ya redesplegado); tras aceptar, fusionar `fix/blocked-conversation-view` a main.

## History
