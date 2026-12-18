---
id: T-20261218-sandboxes-empty-state
status: in_progress
phase: F8 Operación en producción
review: human
files:
  - dashboard/src/ui/pages/SandboxesPage.vue
  - dashboard/src/ui/i18n/en.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 79f167fa66bd
sessions: fc1b0921-5786-46ac-87b4-3baf50fc33db
---
# Rediseño del estado vacío de Sandboxes

## Request
"esta vista no me gusta, es muy fea" (Observe › Sandboxes sin datos: filtros Harness/State, leyenda de estados, texto largo "How the state is known" suelto y vacío centrado con icono).

## Clarifications
- Q: ¿Qué es lo más feo? | A: Leyenda + texto suelto, vacío demasiado soso, filtros inútiles sin datos, todo en general | by: Marta
- Q: ¿Cómo quieres el estado vacío? | A: Una tarjeta guía: Card con título, explicación corta, los 3 estados como mini-leyenda, ejemplo de código "sandbox: container", sin filtros hasta que haya datos y "How the state is known" plegado dentro | by: Marta

## Target shape
Sin sandboxes (lista vacía): solo cabecera + una `Card` centrada (max ~640px):
```
 Observe / Sandboxes
 ┌──────────────────────────────────────────┐
 │ [icono]  No sandboxes yet                │
 │ Each task a harness runs in a container  │
 │ shows up here, with state and commands.  │
 │ ● In use  ● Stopped  ● No signal         │
 │ ┌ sandbox: container ──────────────────┐ │
 │ └──────────────────────────────────────┘ │
 │ ▸ How the state is known                 │
 └──────────────────────────────────────────┘
```
Con datos: filtros y leyenda compacta como ahora (sin cambios de comportamiento). Solo componentes de `dashboard/src/ui/components/` (Card, Pill, CodeBlock, Disclosure).

## Decisions
- Filtros y leyenda de página solo se muestran cuando hay sandboxes (clarificación 2).
- Con datos se mantiene la leyenda actual, porque la tarjeta guía cubre el vacío (assumption).

## Acceptance criteria
- [ ] Sin sandboxes no aparecen filtros ni leyenda suelta; se ve la tarjeta guía
- [ ] La tarjeta incluye mini-leyenda de estados, ejemplo de código y nota plegada
- [ ] Con datos la vista funciona igual que antes
- [ ] `npm run typecheck` y `npm test` en dashboard pasan; capturas revisadas en el navegador
- [ ] docs-site/platform/dashboard.md refleja el cambio si aplica

## Assumptions
- [ ] Con datos no se toca la leyenda ni los filtros
- [ ] El ejemplo de código es texto fijo (`sandbox: container`)

## Next step
Marta ejecuta `/approve T-20261218-sandboxes-empty-state`; luego implementar y pedir validación.

## History
