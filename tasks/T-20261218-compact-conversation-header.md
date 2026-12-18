---
id: T-20261218-compact-conversation-header
status: done
phase: F8 Operación en producción
review: human
files:
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/src/ui/components/TraceSummaryPanel.vue
  - dashboard/src/ui/components/ThreadTechnicalPane.vue
  - dashboard/src/domain/pane-split.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 97216c0bb963
sessions: aefd6834-f737-461a-afad-9f19b8864d35
accepted_by: Marta
accepted_on: 2026-12-18
---
# Cabecera compacta del detalle de conversación y divisor de paneles

## Request
"Toda la parte de arriba poder hacerla más compacta. Quita el mensaje del usuario «¿Tenéis stock del modelo azul?» e intenta que ocupe todo menos alto, quiero aprovechar mejor el espacio. Además quiero que la parte de la izquierda y derecha se pueda ajustar su anchura con un slider también."

## Clarifications
- Q: ¿Qué hago con la franja «Labels & queues»? | A: Pasarla a la fila de controles | by: Marta
- Q: ¿Cómo quieres el slider de anchura entre izquierda y derecha? | A: Divisor arrastrable (barra vertical con ratón y flechas, doble clic restablece, se recuerda) | by: Marta
- Q: ¿Alcance Technical/Business? | A: Cabecera en ambas, divisor solo en Technical | by: Marta
- Q: Quitar el título (mensaje del usuario) | A: «Quita el mensaje del usuario» (ya en la petición) | by: Marta

## Target shape
Antes: barra (Conversation + acciones) / fila de controles / título / franja Labels & queues / paneles.
Después:
```
Conversation cliente-eva  Copy ID                 [Annotate][Add to queue][Add to dataset][X]
VIEW [Technical|Business]  No labels · Not in a queue · [Show]   stats…  weather-assistant · fecha
(chips de prompt/commit en la misma fila si existen)
┌ panel izquierdo ─────────┐║┌ panel derecho ───────────┐     ║ = divisor arrastrable
```
- Se elimina el `<h2>` con el título.
- `TraceSummaryPanel`: los chips (etiquetas, colas, evaluaciones) y «Show/Hide» viven en la fila de controles; al abrir, el detalle se despliega debajo como hoy.
- `ThreadTechnicalPane`: rejilla izquierda · divisor · derecha; `role="separator"` con `aria-valuenow`; arrastre con puntero, flechas ±16 px, doble clic = proporción por defecto (2fr/3fr), mínimo 260 px por lado, ancho guardado en `localStorage` (`mt.thread-pane.split`). Los límites viven en `domain/pane-split.ts`.

## Decisions
- Divisor arrastrable en vez de slider aparte (clarificación 2); mismo patrón que el redimensionado del drawer.
- Chips en la fila de controles (clarificación 1); el detalle desplegable no cambia.
- Business no tiene paneles equivalentes: solo recibe la cabecera compacta (clarificación 3).
- Componentes martia existentes (Pill, Button, SegmentedControl, Disclosure); el divisor se documenta en ui-conventions.

## Acceptance criteria
- [x] No aparece el mensaje del usuario como título en la cabecera | evidence: tests/ui/conversations.test.ts y pages-and-components.test.ts (`not.toContain` del título), pasan
- [x] Etiquetas/colas están en la fila de controles y la cabecera mide menos que antes | evidence: el texto de la cabecera renderizada muestra los chips en la misma fila (test); se quitan dos filas (título y franja). Altura real sin medir en navegador: la valida Marta
- [x] El divisor se arrastra, responde a flechas, doble clic restablece y el ancho persiste | evidence: lógica en tests/domain/pane-split.test.ts (límites, lectura, movimiento); el gesto de arrastre NO se ha probado en navegador, lo valida Marta
- [x] Mínimos respetados y sin scroll horizontal por debajo de 900 px (paneles apilados) | evidence: mínimos en pane-split.test.ts; apilado por @media 899px (CSS), sin comprobar en navegador
- [x] typecheck, tests y build del dashboard pasan | evidence: `npm run typecheck` OK, `vitest run` 1132/1132, `npm run build` OK

## Assumptions
- [x] El detalle desplegable de Labels & queues se queda como está (solo cambia dónde está el disparador) | confirmed: Marta 2026-12-18
- [x] En compacto (<900 px) los paneles se apilan y el divisor se oculta | confirmed: Marta 2026-12-18
- [x] Proporción por defecto 2fr/3fr, guardada por navegador (no por usuario ni en servidor) | confirmed: Marta 2026-12-18

## Next step
Marta valida en el navegador (plan de pruebas en el mensaje); luego `/confirm` y `/accept`, y fusión a main.

## History
- 2026-12-18 definición creada tras leer ThreadDrawer, ThreadTechnicalPane y TraceSummaryPanel.
