---
id: T-20261223-sandboxes-scale
status: in_progress
phase: Dashboard UX
review: human
files:
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 282f69601499
sessions: 56d5ad41-0d9d-4680-83a4-a6f6a3c5b8f5
---
# Sandboxes: terminal para miles de sandboxes

## Request
"esta interfaz no me gusta nada, quiero un cambio radical" (pantalla Sandboxes) y "Algo como la 157 me gusta pero ten en
cuenta que puede haber miles de sandboxes, reorientalo en base a eso". Marta respondió "okay" al diseño 158 del canvas.

## Clarifications
- Q: ¿Qué estructura quieres? | A: Enséñame las 3; después, algo como la 157 (terminal) pensada para miles (158), "okay" | by: Marta
- Q: ¿Qué molesta de la pantalla actual? | A: Se ve vacía y plana, Tabla cortada | by: Marta
- Q: ¿Qué debe encontrar el buscador? | A: Id y tarea | by: Marta
- Q: ¿Herramientas de la consola (buscar en la salida, solo errores y denegados, copiar)? | A: Todas | by: Marta
- Q: ¿Cómo moverse por la lista? | A: Páginas de 50 | by: Marta
- Q: ¿Una o dos tareas? | A: Todo en una rama | by: Marta

## Target shape
Diseño 158: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD#artboard-SandboxesTerminalEscala

```
API  GET /sandboxes?from&to&harness&search&state&denied&sort&page&limit
     -> { items, total, counts: { all, running, no_signal, stopped } }
     search: id o taskId · limit por defecto 50 · todo filtrado en ClickHouse

Dashboard
┌ lista (340px) ────────────┐ ┌ cabecera: id, estado, datos, abrir conversación ┐
│ buscador                  │ ├ terminal oscura ────────────────────────────────┤
│ All/In use/No signal/Stop │ │ buscar en salida · solo errores · copiar        │
│ orden · solo denegados    │ │ 18:47:19 $ printf …                             │
│ filas compactas           │ │                                                 │
│ 1–50 de N  ‹ ›            │ │                                                 │
└───────────────────────────┘ └─────────────────────────────────────────────────┘
```

## Decisions
- El estado, la búsqueda y la paginación pasan al servidor: hoy solo llega la primera tanda y el estado se filtra en el navegador.
- El contrato solo añade parámetros y campos; no hay migración.
- Componentes martia de `dashboard/src/ui/components/`; sin gradientes. El sidebar no se toca (tiene su propia tarea).

## Acceptance criteria
- [x] La lista pagina de 50 en 50 y muestra el total real | evidence: handlers.test.ts (offset 100 en page=3) y sandboxes.test.ts (1–3 of 120, Next) pasan
- [x] Buscar por id o tarea encuentra sandboxes de cualquier página | evidence: harness.test.ts contra ClickHouse desechable (migraciones aplicadas): búsqueda por tarea
- [x] Los filtros de estado, harness y denegados, y el orden, actúan sobre todos los sandboxes; los contadores cuadran | evidence: harness.test.ts (estado, denegados, contadores) y sandboxes.test.ts; el orden se comprueba como parámetro en handlers.test.ts
- [x] La consola permite buscar en la salida, ver solo errores y denegados, y copiar | evidence: sandboxes.test.ts (buscar y solo errores); copiar no probado en navegador
- [ ] No hay scroll horizontal en la lista
- [x] docs-site actualizado | evidence: docs-site/platform/api.md y dashboard.md
- [x] Pasan typecheck, tests y build de `api` y `dashboard`, y los tests de integración de sandboxes | evidence: api 1508 pasan; dashboard 1187 pasan y build OK; harness.test.ts 4/4

## Assumptions
- [ ] Las opciones de orden son: última señal (por defecto), más comandos y más denegados
- [ ] La leyenda de estados desaparece; la explicación queda como ayuda junto a los filtros
- [ ] El estado vacío actual (guía sin sandboxes) se mantiene
- [ ] Al entrar se abre el primer sandbox de la lista
- [ ] La respuesta incluye `harnesses` para que el selector no dependa de la página
- [ ] La cabecera y el rango de fechas de la barra superior no cambian; `SandboxesPage.vue` entra en la lista de botones-fila permitidos

## Next step
Falta la comprobación visual en navegador (criterio «sin scroll horizontal») tras `make api dashboard`.

## History
- 2026-12-23 creada en `.worktrees/sandboxes-scale`, rama `feat/sandboxes-scale`.
