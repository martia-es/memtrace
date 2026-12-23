---
id: T-20261223-safari-modal-centered
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/Modal.vue
approved_by: Marta
approved_on: 2026-12-23
fingerprint: b67795f849d4
sessions: 5cc2a3c3-0f79-4f0d-be77-28f37d79ade2
accepted_by: Marta
accepted_on: 2026-12-23
---
# Los modales de alto fijo salen a la izquierda en Safari

## Request
Marta, con una captura de Settings en Safari: «esto pasa solo en safari ¿lo arreglas?» y después «Lo sigo sin ver bien».

## Clarifications
- none: un solo fichero, renombrar una clase CSS interna; no cambia contrato ni estructura y el resultado esperado es «centrado» (lo pide la captura).

## Target shape
En `Modal.vue` la clase CSS `fixed` pasa a `fixed-height` (la prop `fixed` no cambia). Quasar tiene una clase global `.fixed { position: fixed }` que se aplica sin querer al recuadro.

```
antes:   :class="{ medium, wide, full, fixed }"
después: :class="{ medium, wide, full, 'fixed-height': fixed }"
```

## Decisions
- Se renombra la clase en vez de forzar `position: relative`: quita el choque en origen.

## Acceptance criteria
- [x] Settings y el modal de alertas salen centrados en Safari | evidence: Marta, tras `make dashboard` y siguiendo el plan de pruebas: «Todo funciona!»
- [x] Siguen con alto fijo y scroll interno | evidence: Marta, misma prueba: «Todo funciona!»
- [x] `npm run typecheck` y `npm test` en `dashboard/` pasan | evidence: typecheck limpio; 134 ficheros, 1185 tests; build correcto

## Assumptions
- [x] Safari ignora `place-items` en horizontal al colocar un hijo `position: fixed` del grid y Chrome no; sin reproducir aún en Safari | confirmed: Marta 2026-12-23

## Next step
Marta comprueba en Safari (⌥⌘R) Settings y el modal de alertas; después `/confirm` y `/accept`.

## History
- 2026-12-23: definida. El arreglo anterior (T-20261218-modal-centered) no atacaba esta causa.
