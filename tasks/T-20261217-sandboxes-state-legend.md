---
id: T-20261217-sandboxes-state-legend
status: done
phase: Maintenance (UI)
files:
  - dashboard/src/ui/pages/SandboxesPage.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/sandboxes.test.ts
approved_by: Marta
approved_on: 2026-12-17
fingerprint: c51c6c883d7c
sessions: b25adab3-433c-4ef5-8489-57b44c9938bc
accepted_by: Marta
accepted_on: 2026-12-17
---
# Sandboxes: leyenda de estados en lugar de la card de texto

## Request
"haz esta pantalla mas bonita, la card de arriba no me gusta" (pantalla Sandboxes, card «How the state is known»).

## Clarifications
- Q: ¿Cómo quieres la card de arriba? | A: Leyenda con 3 estados (franja fina con tres pills y frase corta, texto largo plegable) | by: Marta
- Q: ¿Qué más cambiar de la pantalla? | A: Solo la card y el estado vacío | by: Marta

## Target shape
Bajo los filtros, en lugar de la card con párrafo largo:

```
● En uso  El harness lo dejó abierto   ● Parado  Se cerró o paró   ● Sin señal  Callado >30 min   [¿Cómo se sabe? ▾]
```
Una fila plana (sin card con borde) con tres `Pill` + frase corta cada una; «¿Cómo se sabe?» despliega (`Disclosure`) el texto largo actual. El estado vacío («No sandboxes yet») se cuida: mismo `EmptyState`, con mejor copy/espaciado. Tabla y detalle no se tocan.

## Decisions
- Solo componentes existentes (`Pill`, `Disclosure`, `EmptyState`), sin gradientes (memoria del usuario). Cambio pequeño de UI, sin contrato ni datos.
- El texto largo se conserva tal cual dentro del plegable (sin perder información).

## Acceptance criteria
- [x] La card de texto largo ya no aparece; hay una leyenda con los 3 estados | evidence: sandboxes.test.ts comprueba la leyenda
- [x] El texto largo sigue accesible al desplegar «cómo se sabe» | evidence: test pulsa el toggle y ve el texto
- [x] Estado vacío más cuidado y test actualizado | evidence: nuevo copy en en/es; test actualizado
- [x] `npm run typecheck` y `npm test` en dashboard pasan | evidence: typecheck limpio, 1123 tests OK

## Assumptions
- [x] Frases cortas de la leyenda redactadas por mí (en y es) | confirmed: Marta 2026-12-17
- [x] Mejora del estado vacío limitada a copy y espaciado, sin icono nuevo | confirmed: Marta 2026-12-17

## Next step
Marta: validar en el navegador y `/confirm` + `/accept`; luego merge a main.

## History
