---
id: T-20261217-clean-span-detail
status: done
phase: F8 Operación en producción
files:
  - dashboard/src/ui/components/SpanInspector.vue
  - dashboard/src/ui/components/SpanTree.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/
sessions: 766c08a4-c851-4f9a-9688-1d430c4ba619
approved_by: Marta
approved_on: 2026-12-17
fingerprint: 30d20d695926
accepted_by: Marta
accepted_on: 2026-12-17
---
# Panel de detalle del span limpio; métricas solo en el árbol

## Request
"Arriba a la derecha tenemos Duration, Tokens y Cost, quiero limpiar esto (además de LLM start+474ms)
para que este panel SOLO muestre las conversaciones tal cual están ahora, pero toda la información
de duración, tokens, costes, modelos... debe aparecer en el árbol de la izquierda solo".

## Clarifications
- Q: ¿Qué se quita del panel derecho? | A: "Duration, Tokens y Cost ... además de LLM start+474ms" | by: Marta
- Q: ¿Qué se queda en el panel derecho? | A: "SOLO muestre las conversaciones tal cual están ahora" (Input/Output y pestañas) | by: Marta
- Q: ¿Dónde va la información? | A: "debe aparecer en el árbol de la izquierda solo" | by: Marta

## Target shape
Panel derecho (SpanInspector): cabecera con icono + nombre del span; sin chips de modelo/proveedor,
sin "LLM · start +474 ms · OK", sin Duration/Tokens/Cost. Debajo, Input/Output y pestañas igual que ahora.

Árbol izquierdo (SpanTree), segunda línea de cada span LLM:
`claude-sonnet-5-2026-01 · 669 tok · $0.00181` (la duración ya sale a la derecha de la fila).

## Decisions
- Modelo, coste y duración ya están en el árbol; solo se añaden los tokens.
- Estado OK/error: el árbol ya lo marca en rojo; se quita del panel con el resto de la línea (asunción).

## Acceptance criteria
- [x] El panel derecho no muestra Duration, Tokens, Cost ni "start +…" | evidence: cabecera de SpanInspector.vue reducida a icono + nombre; typecheck OK
- [x] El árbol muestra modelo, tokens, coste y duración de cada span LLM | evidence: subLabel de SpanTree.vue añade "N tok"; pendiente verlo en navegador (Marta)
- [x] `npm run typecheck` y `npm test` pasan en `dashboard/` | evidence: typecheck sin errores; vitest 1101/1101

## Assumptions
- [x] Se quitan también los chips de modelo/proveedor del panel (entran en "modelos") | confirmed: Marta 2026-12-17
- [x] El estado OK/error se quita del panel; el árbol lo sigue marcando | confirmed: Marta 2026-12-17
- [x] Las pestañas Attributes/Events/Metadata no cambian (siguen con start time y offset) | confirmed: Marta 2026-12-17
- [x] Sin cambio de docs-site | confirmed: Marta 2026-12-17

## Next step
Marta valida en navegador y ejecuta `/confirm` y `/accept`; después se fusiona a main.

## History
