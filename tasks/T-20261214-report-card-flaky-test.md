---
id: T-20261214-report-card-flaky-test
status: done
phase: observability UI
files:
  - dashboard/tests/ui/report-view.test.ts
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 19bdec86adf5
sessions: dcf3c2bf-45de-42d5-8775-990dedabe8ea
accepted_by: Marta
accepted_on: 2026-12-14
---
# El test de borrar un informe desde su tarjeta deja de fallar a ratos

## Request
"sii" (a arreglar el test de Reports que ya fallaba en main).

## Clarifications
- none: un solo fichero de test, sin cambio de comportamiento ni alternativas que decidir.

## Target shape
`npx vitest run tests/ui/report-view.test.ts` pasa siempre. El helper `click` del test espera unos milisegundos antes de pulsar.
La app no cambia.

## Decisions
- La causa: Vue ignora un clic lanzado en el mismo milisegundo en que se abre el menú, así que el menú no se cierra y el segundo clic lo cierra en vez de abrirlo. Solo le pasa a un test.

## Acceptance criteria
- [x] El fichero de test pasa 5 veces seguidas y `npm test` completo pasa | evidence: 5/5 con 8 de 8; npm test 1053 de 1053; typecheck OK

## Assumptions
- none

## Next step
Aceptación de Marta; después fusionar `test/report-card-flaky-menu` a main.

## History
