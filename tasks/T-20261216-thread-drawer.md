---
id: T-20261216-thread-drawer
status: done
phase: F8 Operación en producción
review: human
files:
  - dashboard/src/ui/pages/TraceDetailPage.vue
  - dashboard/src/ui/pages/MetricsPage.vue
  - dashboard/src/ui/pages/AnnotationQueueReviewPage.vue
  - dashboard/src/ui/components/RunItemPanel.vue
  - dashboard/src/ui/components/TraceAnnotationsPanel.vue
  - dashboard/src/ui/components/TraceFeedbackStrip.vue
  - dashboard/src/ui/components/TraceSummaryPanel.vue
  - dashboard/tests/
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/src/ui/components/ThreadTechnicalPane.vue
  - dashboard/src/ui/components/ThreadBusinessPane.vue
  - dashboard/src/ui/components/ConversationPreview.vue
  - dashboard/src/ui/pages/ConversationDetailPage.vue
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/ui/router.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/domain/thread-drawer.ts
  - dashboard/tests/domain/thread-drawer.test.ts
  - dashboard/tests/ui/components/ThreadDrawer.test.ts
  - dashboard/tests/ui/components/ConversationPreview.test.ts
  - dashboard/tests/ui/conversations.test.ts
  - dashboard/tests/ui/pages-and-components.test.ts
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: f2eef8a7514a
sessions: b0658d36-45e5-4cd4-8e14-167f5995a27d
accepted_by: Marta
accepted_on: 2026-12-16
---
# Panel de conversación completo (drawer de dos columnas) y fin de la pantalla completa

## Request
"Si estoy en esta pantalla (Conversations con la vista previa) y le doy a «Open full view» se abre
otra. No me gusta. Me gustaría que en el panel que se abre por la derecha ya tengamos toda la info
que necesitemos, como en LangSmith. 1) Si solo es 1 thread de una conversación, que se pueda elegir
entre visión técnica o de negocio y se vea más o menos detalle. 2) Si hay más de 1 thread, que se vea
toda la conversación (no se puede elegir menos)." Después: "Okay, me gusta [el diseño]. Hazlo así en
el dashboard, eliminando las pantallas que no hagan falta (elimina código para ir limpiando)".
Diseño aprobado: https://claude.ai/artifact/LhaZN2QN8guS9CmPKvz7fm (6 vistas).

## Clarifications
- Q: ¿Qué hago con la pantalla completa de conversación (/conversations/:id: Table/Tree/Harness)? | A: Eliminarla y redirigir (la ruta antigua abre Conversations con el panel abierto) | by: Marta
- Q: ¿Dónde vive ahora la vista Harness? | A: Dentro del panel, como tercer valor de View solo si la conversación la generó un harness | by: Marta
- Q: ¿Mantengo la página de traza (/traces/:id)? | A: Mantenerla, el panel enlaza a ella desde cada thread | by: Marta
- Q: ¿Qué diseño sigue el panel? | A: El del artifact aprobado (6 vistas); «Hazlo así en el dashboard» | by: Marta
- Q: ¿Se borra código muerto? | A: Sí, «eliminando las pantallas que no hagan falta (elimina código para ir limpiando)» | by: Marta
- Q: La página de traza (`/traces/:id`) sigue existiendo; ¿se quita también? | A: Sí, «lo que ya no sea accesible desde el dashboard quiero quitarlo» | by: Marta
- Q: Panel de anotaciones, franja de feedback, resumen de la traza y prompts usados solo están en esa página; ¿qué se hace con ellos? | A: Moverlos al panel (vista Technical) | by: Marta
- Q: Enlaces que llevan a una traza (Metrics, cola de anotación, Runs, doble clic en Traces) | A: Al panel de Traces: `/traces/:id` redirige a la lista con `?open=<id>&group=flat` | by: Marta
- Q: ¿Propuesta de diseño en el artifact para mover esos cuatro elementos al panel? | A: «Sin propuesta de artifact, hazlo freely» (decido yo dónde va cada uno) | by: Marta

## Target shape
Un thread = una traza de la conversación. Al pulsar una fila de Conversations (o de Traces) se abre
un panel superpuesto, ancho (por defecto ~860 px, redimensionable, recordado) y a toda altura:

```
┌ Thread  <id> Copy ID ───────────── Annotate · Add to queue · Add to dataset* · ✕ ┐
│ VIEW [Technical|Business|Harness**]  DETAIL [Summary|Full]   Open trace ↗        │
├──────────────────────┬────────────────────────────────────────────────────────────┤
│ Turns / Steps        │ título + chips                                              │
│ filtro · resumen     │ Technical·Full: Input / Output / Attributes del span        │
│ árbol de turns/spans │ Technical·Summary: KPIs + Input/Output del turn            │
│ (Business: pasos en  │ Business: conversación + resultado (+ pasos y checks en Full)│
│  lenguaje llano)     │ Varios threads: todos los threads seguidos (Detail = Full 🔒)│
└──────────────────────┴────────────────────────────────────────────────────────────┘
 * solo en Technical   ** solo si la conversación es de harness
```

- 1 thread (una traza, o una conversación con un solo turn): View Technical/Business + Detail Summary/Full.
- Varios threads: conversación completa; View Technical/Business, Detail fijo en Full con candado.
- Sin permiso `trace:read_technical`: solo Business, sin selector de View (igual que hoy en la página de traza).
- Enlace profundo: `?open=<id>&view=technical|business|harness&detail=summary|full` en la query de Conversations.
- Código:

```
dashboard/src/ui/components/
  ThreadDrawer.vue          (nuevo: cascarón superpuesto, redimensionable, barra de acciones, View/Detail)
  ThreadTechnicalPane.vue   (nuevo: árbol + SpanInspector/IoPanel ya existentes)
  ThreadBusinessPane.vue    (nuevo: conversación + pasos, con ConversationThread/Steps/MarkdownText existentes)
  ConversationPreview.vue   (ELIMINADO, lo sustituye ThreadDrawer)
dashboard/src/ui/pages/ConversationDetailPage.vue   (ELIMINADA)
dashboard/src/ui/router.ts  conversation -> redirect a conversations?open=<id> (el nombre de ruta se conserva)
dashboard/src/domain/thread-drawer.ts  (lógica pura: modo según nº de threads y permisos, filas del árbol)
```

## Decisions
- Un thread es una traza (la lista de «Traces» de la conversación hoy). Supuesto registrado abajo.
- La ruta `conversation` se conserva como redirección con el mismo nombre: los enlaces existentes (Sandboxes, página de traza) siguen valiendo sin tocarlos ni sus tests de router (clarificación 1).
- La página de traza no se toca (clarificación 3); el panel enlaza a ella con «Open trace ↗» en vez del antiguo «Open full view».
- Sin cambios de API ni de contrato: el panel usa lo que ya existe (`getConversation`, `getConversationTree`, `getTranscript`, `getTrace`).
- Se reutilizan componentes existentes (`SegmentedControl`, `Button`, `Card`, `SpanInspector`, `ConversationTree`, `HarnessView`, `MarkdownText`…); no hay estilos ni elementos propios si ya hay componente (CLAUDE.md, `docs/ui-conventions.md`).
- Se elimina el código que quede sin uso (página, componente de vista previa, claves i18n `conversationDetailPage.*` y `conversationPreview.open_full_view`, y sus tests); el dominio `conversation-preview.ts` es de los datasets y se conserva.
- Sin ADR: es una pantalla/componente que sigue patrones existentes. Convención nueva (panel de conversación) va en `docs/ui-conventions.md`; docs-site se actualiza para quien usa la herramienta.
- Tarea de UI grande: `review: human`, ya con propuesta aprobada en el artifact.

- Traza: se elimina `TraceDetailPage` y `/traces/:id` redirige a Traces con el panel abierto; anotaciones, feedback, resumen y prompts usados pasan al panel (vista Technical). Sin propuesta de artifact por decisión expresa de Marta; la colocación la decide el asistente y se anota en Assumptions.

## Acceptance criteria
- [x] Pulsar una fila abre el panel ancho de dos columnas; ✕, Esc y clic fuera lo cierran; el ancho se recuerda | evidence: `ThreadDrawer.test.ts` (ancho 880/teclas/doble clic, cierre con ✕, fondo y Esc) y `pages-and-components.test.ts` (clic en fila abre, ✕ cierra) en verde
- [x] 1 thread: View Technical/Business y Detail Summary/Full cambian el contenido (4 vistas) | evidence: `conversations.test.ts` «one thread…» (Technical·Full con spans hijos, Summary sin ellos, Business) en verde
- [x] Varios threads: conversación completa, View elegible y Detail fijo en Full con candado | evidence: `conversations.test.ts` «several threads…» (2 tests) en verde
- [x] «Add to dataset» solo en Technical; Annotate y Add to queue siguen | evidence: test «switches to Business, which hides Add to dataset» y test que comprueba que Annotate emite la última traza
- [x] Una conversación de harness ofrece View «Harness»; una que no lo es, no | evidence: test «offers the Harness view only for harness conversations…»
- [x] Sin `trace:read_technical` solo se ve Business, sin selector de View | evidence: test «people who cannot read the technical trace…» y `thread-drawer.test.ts`
- [x] `/conversations/:id` redirige a la lista con el panel abierto; `?open=`, `view` y `detail` sobreviven a un reload | evidence: test «old conversation links» (redirección) y «reopens it from a link with ?open=»; `view`/`detail` se leen de la query en `ThreadDrawer`
- [x] ConversationDetailPage, ConversationPreview y sus claves i18n/tests ya no existen; no queda código sin uso | evidence: `git rm` de ambos y de su test; claves `conversationDetailPage.*`, `conversationPreview.*` y 7 de `conversationsPage.*` borradas; `getTranscript` se conserva porque lo usa `PromptPlayground`
- [x] `npm run typecheck`, `npm test` y `npm run build` del dashboard pasan; `python3 scripts/check-md-links.py` pasa | evidence: typecheck sin errores, 121 ficheros / 1111 tests en verde, build OK, «OK: 225 Markdown files»
- [x] docs/ui-conventions.md y docs-site/platform/dashboard.md describen el panel nuevo | evidence: sección «Panel de conversación» y «Reading a conversation»; sin menciones a «Open full view» (grep vacío)

## Assumptions
- [x] Colocación libre (sin propuesta, por decisión de Marta): prompts y commit bajo las cifras de la cabecera; «Try another prompt version» y «Fix with a prompt change» en la barra superior (solo Technical); franja de feedback y sección plegable «Labels, evaluations and review queues» bajo la cabecera (Technical y Business), siempre sobre el último thread | confirmed: Marta 2026-12-16
- [x] Annotate ya no se acota al span seleccionado (la página de traza sí lo hacía) | confirmed: Marta 2026-12-16
- [x] Se borraron las claves `traceDetailPage.*` y el componente `TraceOverviewBar`; `TraceTimeline` (ya sin uso antes de esta tarea) no se toca | confirmed: Marta 2026-12-16
- [x] Un thread equivale a una traza de la conversación (los `turns` del árbol de conversación) | confirmed: Marta 2026-12-16
- [x] Technical·Summary es el mismo árbol con solo la raíz de cada thread (y a la derecha el inspector de esa raíz); Full añade todos los spans. No hay tarjetas de KPIs propias: las cifras van en la cabecera del panel | confirmed: Marta 2026-12-16
- [x] Business no tiene columna izquierda: es una sola columna con el chat (con varios threads, un bloque por thread). Es más simple que el diseño aprobado, que mostraba una lista de pasos a la izquierda | confirmed: Marta 2026-12-16
- [x] En Business, «Summary» es solo lo que se dijeron; «Full» añade cómo se construyó cada respuesta (guardrails, pasajes, herramientas) con `ConversationSteps`; el texto sale de los spans, ya no de la transcripción | confirmed: Marta 2026-12-16
- [x] Vista por defecto: Technical·Full para quien tiene permiso técnico, Business·Summary para el resto | confirmed: Marta 2026-12-16
- [x] El panel pide el árbol de hasta 100 threads de la conversación (el límite que ya usaba la pantalla completa) | confirmed: Marta 2026-12-16
- [x] Doble clic en una fila de conversación ya no hace nada especial (un clic abre el panel); en una traza suelta sigue abriendo la página de traza | confirmed: Marta 2026-12-16
- [x] Los tests de otras páginas que registran una ruta `conversation` de pega no cambian (la ruta conserva su nombre) | confirmed: Marta 2026-12-16
- [x] El texto de la interfaz va en inglés (como el resto del dashboard) y también en es.ts | confirmed: Marta 2026-12-16
- [x] No se ha probado en un navegador real contra la API (el servidor de desarrollo no arrancó en el worktree por una dependencia ausente); solo tests de jsdom, typecheck y build | confirmed: Marta 2026-12-16

## Next step
Validar el panel (ahora con la traza integrada) en el navegador; después `/confirm`, `/accept` y merge. (Ronda anterior:) Nueva ronda de alcance (traza): hacer la propuesta de diseño de los cuatro elementos en el panel, que Marta la apruebe y volver a pedir `/approve`. El resto de la tarea ya está construido y verificado.

## Next step (anterior)
Validar visualmente en Conversations (plan de pruebas en el mensaje de entrega); después `/confirm`, `/accept` y merge a main.

## History
- 2026-12-16: definición creada tras revisar ConversationPreview, ConversationDetailPage, ConversationsPage y TraceDetailPage.
- 2026-12-16: la tarea se amplía: se elimina también la página de traza y sus funciones pasan al panel.
- 2026-12-16: construido en `feat/thread-drawer`; pasa a verificación.
