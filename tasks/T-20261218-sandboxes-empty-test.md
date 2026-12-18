---
id: T-20261218-sandboxes-empty-test
status: done
phase: F8 Operación en producción
files:
  - dashboard/tests/ui/sandboxes.test.ts
approved_by: Marta
approved_on: 2026-12-18
fingerprint: f1889288b5b1
sessions: fc1b0921-5786-46ac-87b4-3baf50fc33db
accepted_by: Marta
accepted_on: 2026-12-18
---
# Test del estado vacío de Sandboxes

## Request
"Hazlo": añadir el test que quedó pendiente de T-20261218-sandboxes-empty-state (la tarjeta guía sin sandboxes y sin filtros).

## Clarifications
- none: un solo archivo de test, sin cambio de comportamiento, estructura ni contrato; la petición viene de Marta ("Hazlo") y no hay alternativas que elegir.

## Target shape
En el test existente "explains how to get sandboxes when there are none" se añaden dos comprobaciones:
```ts
expect(wrapper.find('[data-testid="sandboxes-empty"]').exists()).toBe(true);
expect(wrapper.find('[data-testid="sandbox-harness-filter"]').exists()).toBe(false);
```

## Decisions
- Se amplía el test existente en vez de crear otro (assumption).

## Acceptance criteria
- [x] `npx vitest run tests/ui/sandboxes.test.ts` pasa con las nuevas comprobaciones | evidence: `npx vitest run tests/ui/sandboxes.test.ts` 5 passed

## Assumptions
- [x] Se amplía el test existente en lugar de crear uno nuevo | confirmed: Marta 2026-12-18

## Next step
Marta ejecuta `/confirm` y `/accept T-20261218-sandboxes-empty-test`; luego fusionar a main.

## History
