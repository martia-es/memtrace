---
id: T-20261223-sandboxes-scale
status: done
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
fingerprint: cb45a76ac38d
sessions: 56d5ad41-0d9d-4680-83a4-a6f6a3c5b8f5
accepted_by: Marta
accepted_on: 2026-12-23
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
- Q: ¿Te vale el diseño 158 una vez desplegado? | A: me sigue sin gustar el diseño; falla la lista y filtros y todo el enfoque; quiero tabla limpia | by: Marta
- Q: ¿Tabla con panel lateral (159-160)? | A: No me gusta nada, quiero que este todo en 1 pantalla, no 2 | by: Marta
- Q: ¿Filas que se despliegan (161)? | A: quiero mantener la vista de terminal consola | by: Marta
- Q: ¿Construyo el diseño 162? | A: Okay! me gusta vamos a probar asi a ver | by: Marta

## Target shape
Diseño 162: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD#artboard-SandboxesUnaPantallaConsola
La API no cambia respecto a lo ya hecho; cambia solo la pantalla.

```
All 3482 | In use 12 | No signal 3 | Stopped 3467        [buscar sandbox o tarea]  [Filters]
Sandbox            Task     Harness   State     Commands  Denied  Last signal
…-t-3482           T-3482   weldon    In use    8         –       now
…-t-0002           T-0002   weldon    Stopped   3         –       7 d ago     <- pulsada
  | buscar en salida · solo errores · imagen, duración · copiar · abrir conversación   (consola oscura)
  | 18:47:19 $ printf …
…-t-3479           …
1–50 de 3482                                                         ‹ Prev  1/70  Next ›
```

## Decisions
- El estado, la búsqueda y la paginación pasan al servidor: hoy solo llega la primera tanda y el estado se filtra en el navegador.
- El contrato solo añade parámetros y campos; no hay migración.
- Componentes martia de `dashboard/src/ui/components/`; sin gradientes. El sidebar no se toca (tiene su propia tarea).

## Acceptance criteria
- [x] Una sola pantalla: tabla a todo el ancho, sin columna lateral ni panel | evidence: Marta lo revisó en http://localhost:8080 («Todo ok»)
- [x] Pestañas por estado con contadores, buscador por id o tarea y páginas de 50 | evidence: sandboxes.test.ts y harness.test.ts (ClickHouse desechable)
- [x] Al pulsar una fila se despliega debajo la consola oscura; al pulsarla otra vez se cierra | evidence: sandboxes.test.ts (abre y cierra la consola)
- [x] La consola permite buscar en la salida, ver solo errores y denegados, copiar y abrir la conversación | evidence: sandboxes.test.ts (buscar, solo errores); copiar y abrir conversación revisados solo en código
- [x] Sin scroll horizontal | evidence: Marta lo revisó en el navegador («Todo ok»)
- [x] docs-site actualizado | evidence: docs-site/platform/dashboard.md y api.md
- [x] Pasan typecheck, tests y build de `dashboard`, y queda desplegado | evidence: dashboard 1210 tests y build OK; api 1508; desplegado con make api dashboard

## Assumptions
- [x] Solo hay una fila abierta a la vez y al entrar no hay ninguna abierta (la URL `?sandbox=` sí la abre) | confirmed: Marta 2026-12-23
- [x] «Filters» despliega harness, solo denegados, orden (última señal, más comandos, más denegados) y la ayuda de estados | confirmed: Marta 2026-12-23
- [x] El estado vacío actual (guía sin sandboxes) se mantiene | confirmed: Marta 2026-12-23
- [x] La respuesta incluye `harnesses` para que el selector no dependa de la página | confirmed: Marta 2026-12-23

## Next step
Fusionada en main. Faltan la confirmación de supuestos y la aceptación de Marta.

## History
- 2026-12-23 creada en `.worktrees/sandboxes-scale`, rama `feat/sandboxes-scale`.
