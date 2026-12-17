---
id: T-20261217-waterfall-labels
status: done
phase: F8 Operación en producción
files:
  - dashboard/src/ui/components/SpanTree.vue
  - dashboard/tests/ui/components/SpanWaterfall.test.ts
approved_by: Marta
approved_on: 2026-12-17
fingerprint: a87c34369db5
sessions: 9044d1bd-8048-4572-ab6d-306112354941
accepted_by: Marta
accepted_on: 2026-12-17
---
# Etiquetas del waterfall que no se salgan del espacio

## Request
"cuidado con lo que se sale del espacio ¿como lo solucionamos?" (captura: la etiqueta de `request_transition`, cerca del borde derecho, se corta, y la lista de turnos tiene scroll horizontal).

## Clarifications
- Q: ¿Aplico esta solución (etiqueta hacia el lado con más hueco, nombre recortado con «…» si no cabe y duración siempre visible, área del waterfall con recorte para no tener scroll horizontal)? | A: Sí | by: Marta

## Target shape
En `SpanTree.vue`, una barra estrecha (< 14% del turno) coloca su etiqueta (icono, nombre, duración):
- a la derecha si a la derecha hay más hueco que a la izquierda; si no, a la izquierda (alineada al final);
- con un ancho máximo igual al hueco de ese lado: el nombre se recorta con «…», la duración no.
El área `.plot` recorta lo que sobresalga (sin scroll horizontal en la lista de turnos).

```
 ──────────────────────────────────────────────────────┐
        model 16.7 s   ▓▓▓                              │
  request_transit… 2 ms ▓   ← hueco a la izquierda       │
 ──────────────────────────────────────────────────────┘
```

## Decisions
- Se elige el lado por el espacio libre (clarificación de Marta); sin tocar el contrato ni los datos.
- La card de hover sigue mostrando el nombre completo.

## Acceptance criteria
- [x] Una barra estrecha cerca del borde derecho pone su etiqueta a la izquierda y con ancho máximo (test) | evidence: `SpanWaterfall.test.ts` («right: calc(8% + 6px)», «max-width: calc(92% - 6px)»), pasa
- [x] Una barra estrecha al principio mantiene la etiqueta a la derecha (test) | evidence: mismo test («left: calc(3%…», sin `right`), pasa
- [x] La lista de turnos no tiene scroll horizontal | evidence: `.plot` con `overflow: hidden`; NO comprobado a ojo en el navegador
- [x] `npm run typecheck` y `npm test` en `dashboard/` en verde | evidence: typecheck sin errores; 1115 tests OK. En la suite completa fallaron 4 tests de constructor de gráficas por tiempo (5 s) con la máquina a carga 56; sueltos pasan (26/26)

## Assumptions
- none

## Next step
Validación de Marta y fusión a main.

## History
- 2026-12-17: definición creada en `.worktrees/waterfall-labels` (rama `fix/waterfall-labels`).
