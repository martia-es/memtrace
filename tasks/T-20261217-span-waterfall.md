---
id: T-20261217-span-waterfall
status: done
phase: F8 Operación en producción
review: human
files:
  - dashboard/src/ui/components/SpanTree.vue
  - dashboard/src/ui/components/ConversationTree.vue
  - dashboard/src/ui/components/ThreadTechnicalPane.vue
  - dashboard/src/domain/waterfall.ts
  - dashboard/src/domain/thread-drawer.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
approved_by: Marta
approved_on: 2026-12-17
fingerprint: de583ccee49d
sessions: 9044d1bd-8048-4572-ab6d-306112354941
accepted_by: Marta
accepted_on: 2026-12-17
---
# Árbol de spans como waterfall y un solo turno abierto

## Request
"quiero que el arbol de spans se vea mas como un waterfall (referencia: LangSmith). Ademas, debe aparecer
solo 1 turno abierto (el que se haya abierto desde el listado) y el resto comprimido."

## Clarifications
- Q: Al abrir una conversación desde el listado agrupado no hay turno concreto. ¿Cuál queda abierto? | A: El del primer error, si no el último (si se entra desde el listado de trazas, ese turno) | by: Marta
- Q: ¿Cómo se ve el waterfall? | A: Como LangSmith: filas compactas de una línea, barra que arranca en su inicio real sobre el eje, nombre y duración junto a la barra, sangrado por profundidad, una sola columna | by: Marta
- Q: Al pasar el ratón por un span, ¿qué se ve? | A: Una card con el desglose (latencia, tokens, modelo, ...) para no perder esa información | by: Marta
- Q: ¿Propuesta de UI previa? (CLAUDE.md: cambios grandes de UI se proponen antes en el artifact) | A: Propuesta 1 (waterfall estilo LangSmith) con iconos por tipo de span; el resto de alternativas descartadas. Artifact: https://claude.ai/artifact/MotnXWXGJFxW2GQfesNyev | by: Marta

## Target shape
Panel izquierdo de la vista técnica (`ConversationTree` → `SpanTree`):

```
Summary  16 runs · P50 801ms · 80 spans · 29.6K tok · $0.09
▶ 1  atender_consulta   Nov14 21:53   OK  699ms            (comprimido)
▼ 2  atender_consulta   Nov14 21:55   OK  881ms            (abierto)
      0     220ms    440ms    661ms    881ms
      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ atender_consulta 881ms
        ▓▓ buscar_documentos 83ms
           ▓▓▓▓▓ llm_razonar 312ms · 955 tok · $0.003
                  ▓ consultar_pedido 72ms
▶ 3  ...
```

- Cada span: una fila compacta; barra posicionada por `offsetMs`/`durationMs` sobre el eje del turno, etiqueta
  (icono de tipo, nombre, duración) junto a la barra; sangría por profundidad; líneas guía del eje atravesando las filas.
- Solo un turno abierto: el elegido por defecto (primer error, si no el último) o el de la selección;
  al elegir un span de otro turno ese se abre y el resto se comprime. Los demás quedan con su cabecera.
- Hover sobre un span: card con el desglose (latencia, % del turno, inicio, modelo, tokens in/out/total, coste, estado), con lo que antes iba en la fila.
- Iconos por tipo de span (agent, retriever, LLM, tool) dentro de la barra y en la card, los de `kindMeta`.
- Panel derecho (inspector del span) sin cambios.

## Decisions
- Se reescribe la presentación de `SpanTree.vue`; `buildRows`/`axisTicks` se reutilizan (datos iguales). Sin cambios de API ni contrato.
- Turno abierto por defecto: función pura en `domain/thread-drawer.ts` (testeable), según la clarificación 1.
- Se usan los componentes `@martia_es/*` ya existentes (Pill, Card, StatusBadge) y colores planos (sin degradados).

## Acceptance criteria
- [x] El árbol se ve como waterfall: filas de una línea, barras sobre eje con inicio real, duración junto a la barra | evidence: `SpanWaterfall.test.ts` comprueba una fila por span y la barra en `left: 10%; width: 40%`; NO comprobado a ojo en el navegador (extensión de Chrome sin conexión)
- [x] Cada span muestra el icono de su tipo (`kindMeta`) | evidence: `SpanTree.vue` pinta `kindMeta(kind).icon` en la barra, la leyenda y la card; sin comprobación visual
- [x] Al pasar el ratón por un span sale una card con latencia, inicio, modelo, tokens y coste | evidence: `SpanWaterfall.test.ts` (card con modelo, «40% of the turn» y coste; desaparece al salir) y `waterfall.test.ts › spanFacts`
- [x] Solo un turno abierto al entrar; el resto comprimidos con su cabecera | evidence: `SpanWaterfall.test.ts › ConversationTree opens a single turn`
- [x] El turno abierto es el del primer error, si no el último (o el de la traza abierta) | evidence: `thread-drawer.test.ts › defaultOpenTurn`
- [x] Elegir un span, colapsar/expandir y los filtros siguen funcionando | evidence: se conservan `buildRows`, el plegado de guardrails y `select`; los 1114 tests pasan, sin prueba manual
- [x] `npm run typecheck`, `npm test`, `npm run build` en `dashboard/` en verde | evidence: typecheck sin errores, 122 archivos / 1114 tests OK, `built in 1.19s`

## Assumptions
- [x] Varios turnos pueden abrirse a mano con la cabecera (solo el estado inicial es «uno abierto») | confirmed: Marta 2026-12-17
- [x] Sin cambios en docs-site/ ni docs/: es un ajuste visual de una pantalla existente | confirmed: Marta 2026-12-17
- [x] Sin sangría extra por profundidad: el inicio real de cada barra ya la desplaza sobre el eje (no distorsiono la escala) | confirmed: Marta 2026-12-17
- [x] La card de hover es propia (Card + Teleport a body), porque los tests prohíben `q-tooltip` y la librería martia no tiene tooltip | confirmed: Marta 2026-12-17
- [x] El modelo y los tokens ya no van en la fila del árbol, solo en la card (como en la propuesta aprobada) | confirmed: Marta 2026-12-17

## Next step
Validación de Marta con el plan de pruebas y, si da el ok, fusionar `feat/span-waterfall` en main. Pendiente comprobarlo a ojo en el navegador.

## History
- 2026-12-17: implementado en `SpanTree.vue`, `ConversationTree.vue`, `waterfall.ts` (`spanFacts`) y `thread-drawer.ts` (`defaultOpenTurn`); i18n es/en.
- 2026-12-17: definición creada en worktree `.worktrees/span-waterfall` (rama `feat/span-waterfall`).
