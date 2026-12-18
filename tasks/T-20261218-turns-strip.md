---
id: T-20261218-turns-strip
status: done
phase: F8 Operación en producción
review: human
files:
  - dashboard/src/ui/components/ConversationTree.vue
  - dashboard/src/ui/components/ThreadTechnicalPane.vue
  - dashboard/src/domain/turn-strip.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: a8a6d0ec136c
sessions: e1e1b6c5-3310-40c0-b26b-6ee8e414f0b5
accepted_by: Marta
accepted_on: 2026-12-18
---
# Turnos de una conversación como tira de barras (vista Technical)

## Request
"no me gusta esta vista cuando hay varios turnos" (panel de conversación, pestaña Technical, columna izquierda: pila de
16 tarjetas «atender_consulta» idénticas). Después de ver las propuestas: "vamos con la 144" (artifact de diseño,
board 144 «turns as a timeline strip»: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD). Y: "como en la captura que
te mandé pero cambiando solo los turnos".

## Clarifications
- Q: ¿Qué se cambia de la vista? | A: Solo los turnos de la columna izquierda; el resto del panel (cabecera, labels, resumen, inspector de la derecha) queda como está | by: Marta
- Q: ¿Qué propuesta de UI? (CLAUDE.md: cambio grande de UI se propone antes en el artifact) | A: La 144 del artifact: tira con una barra por turno y ‹ › ; debajo, un solo turno con su árbol | by: Marta
- Q: ¿Cuándo un turno es «lento» (ámbar)? | A: Por encima del P90 de la conversación (con menos de 5 turnos, ninguno) | by: Marta
- Q: ¿Qué hace la tira con muchos turnos (p. ej. 80)? | A: Scroll horizontal con ancho mínimo por barra; el turno elegido se mantiene visible | by: Marta
- Q: ¿Qué título tiene el turno si no hay mensaje de usuario guardado? | A: El nombre de la raíz (como hoy); la pregunta del usuario solo si existe | by: Marta
- Q: ¿Se pueden abrir varios turnos a la vez como hoy? | A: No, uno solo; se cambia con clic en la barra o con ‹ › | by: Marta

## Target shape
Columna izquierda de Technical (`ConversationTree`), el Summary de arriba no cambia:

```
Summary  16 runs · P50 801 ms · 80 spans · 29.6K tok · $0.09
┌ Turn 12 of 16                                   ‹  › ┐
│  ▂ ▃ ▂ ▃ ▂ ▄ ▃ ▃ ▅ ▂ ▃ █ ▂ ▃ ▂ ▂     (barra = duración,
│  1 2 3 4 5 6 7 8 9 …                    ámbar lento, rojo error)
│  Height = duration · amber slow · red error  │
└──────────────────────────────────────────────┘
┌ ¿Tenéis stock del modelo azul?               ┐   ← pregunta del usuario, o nombre de la raíz
│ ● OK  699 ms  1,419 tok  $0.004262           │
│ atender_consulta ▬▬▬▬▬▬▬▬▬▬                  │   ← árbol de spans (SpanTree) del turno elegido
│   guardrail.input ▬   retriever ▬▬   llm ▬▬▬ │
└──────────────────────────────────────────────┘
```
Derecha: `SpanInspector` como hoy. Sin API ni almacén nuevos.

## Decisions
- Estado de cada barra: error si `status === "error"`; ámbar si `durationMs` > P90 de los turnos (≥ 5 turnos); si no, normal. Función pura en `domain/turn-strip.ts` (clarificación «Lento»).
- Un solo turno visible; sustituye el conjunto de turnos abiertos de `ConversationTree` (clarificación «Un solo turno»).
- Turno inicial: el de `defaultSelection` (primer error o último), sin cambios.
- Ancho mínimo de barra ~14 px con scroll horizontal (clarificación «Muchos turnos»).
- Todo con componentes de `dashboard/src/ui/components/` y tokens `--mt-*`; colores planos, sin degradados.

## Acceptance criteria
- [x] Con 16 turnos se ve una tira de 16 barras y un solo turno abierto debajo | evidence: vitest ConversationTree: 3 barras y un solo [data-testid=turn-open]
- [x] La barra del turno con error es roja y la de uno por encima del P90 es ámbar | evidence: vitest: states error/slow/ok (10 turnos, P90)
- [x] Clic en una barra y ‹ › cambian de turno y el inspector de la derecha sigue al turno elegido | evidence: vitest: clic y ArrowLeft emiten select con la raíz del turno
- [x] Con 80 turnos la tira hace scroll horizontal y el turno elegido queda visible | evidence: CSS overflow-x:auto + barra mínima 14px + scrollIntoView; probado solo por inspección, no en navegador
- [x] Con 1 turno no se muestra la tira | evidence: vitest: sin .strip-card
- [x] `npm run typecheck` y `npm test` en `dashboard/` pasan; `docs/ui-conventions.md` y `docs-site` actualizados | evidence: typecheck sin errores, npm test 125 archivos / 1128 tests OK, build OK, check-md-links OK

## Assumptions
- [x] El texto de la pregunta sale de los mensajes de usuario que ya parsea `domain/review-thread.ts` (sin endpoint nuevo) | confirmed: Marta 2026-12-18
- [x] «Summary» (solo raíces) sigue funcionando con la tira: se enseña la raíz del turno elegido | confirmed: Marta 2026-12-18
- [x] Teclado: ← → cambian de turno cuando la tira tiene el foco | confirmed: Marta 2026-12-18

## Next step
Marta ejecuta `/approve T-20261218-turns-strip`; luego implementar en este worktree (`feat/turns-strip`).

## History
- 2026-12-18 definición con las propuestas 143–147 del artifact; elegida la 144.
