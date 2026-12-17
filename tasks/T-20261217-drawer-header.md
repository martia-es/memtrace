---
id: T-20261217-drawer-header
status: done
phase: F8 Operación en producción
review: human
files:
  - dashboard/package.json
  - dashboard/package-lock.json
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/src/ui/components/TraceSummaryPanel.vue
  - dashboard/tests/ui/conversations.test.ts
  - dashboard/src/ui/components/Button.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - docs/ui-conventions.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-17
fingerprint: c7d8ddc77924
sessions: cd2226db-2219-41d2-b34a-83091e319355
accepted_by: Marta
accepted_on: 2026-12-17
---
# Cabecera del panel de conversación: iconos Phosphor, franja de labels y botones nuevos

## Request
Cabecera del panel lateral de conversación/traza: (1) iconos de la derecha feos, cambiar de librería; (2) "Labels, evaluations and review queues" no se entiende que se expande y expandido es feo; (3) quitar "🔒 Whole conversation"; (4) rediseñar los botones de toda la app (Annotate, Add to queue, Add to dataset).

## Clarifications
- Q: Qué librería de iconos | A: Phosphor (tras ver una comparativa de 4) | by: Marta
- Q: Cómo rediseñar la sección de labels | A: Chips resumen + chevron | by: Marta
- Q: Alcance del rediseño de botones | A: También la librería @martia_es (está en /Users/marta/Proyectos/design-system) | by: Marta
- Q: Propuesta visual antes de implementar | A: Sí, propuesta primero (hecha: tablero 142 del artifact de diseño) | by: Marta
- Q: Validación | A: Rama + plan de pruebas | by: Marta
- Q: Quitar "Whole conversation" | A: Ya en la petición: "Quita lo de 🔒 Whole conversation" | by: Marta

## Target shape
Según el tablero 142 del artifact de diseño:
- Cabecera de ThreadDrawer sin el bloque "Detail · Whole conversation"; métricas (hilos, latencia, tokens, coste) y cierre con iconos Phosphor (trazo regular).
- Franja "Labels & queues" de una línea: chevron + chips ("No labels", "Not in a queue", "2 evaluations") y "Show/Hide"; toda la fila clicable. Abierta: tres columnas planas (Human labels, Review queues, Evaluations) sin tarjetas con borde, cada una con su acción.
- Botón nuevo: plano, radio 8, 34/28 px, primario/secundario con borde/ghost/danger; Annotate primario, Add to queue y Add to dataset secundarios con icono.
- Estilos del botón cambiados en el repo de la librería (`design-system`, paquetes `css`/`vue`), en su propia rama; el dashboard sube a esa versión.

## Decisions
- Iconos Phosphor en el dashboard, empezando por ThreadDrawer; el resto de iconos Material queda pendiente en `docs/backlog.md` | clarification: Phosphor.
- Franja con chips + chevron | clarification.
- Botones: se cambian en la librería, no con override en el dashboard | clarification.

## Acceptance criteria
- [x] La cabecera no muestra "Whole conversation" | evidence: test conversations.test.ts actualizado (sin `detail-locked`), 1106 tests pasan
- [x] Los iconos de la cabecera son Phosphor | evidence: ThreadDrawer usa `@phosphor-icons/vue` en métricas, botones y cierre; typecheck OK
- [x] La franja de labels muestra resumen cerrada y tres columnas planas abierta, y se despliega con clic en toda la fila | evidence: TraceSummaryPanel con `Disclosure` (cabecera completa clicable); verificación visual pendiente de la persona
- [x] Los botones de la app usan el aspecto nuevo desde la librería | evidence: commit 03692d1 en design-system (rama feat/compact-buttons), 112 tests y build OK; el dashboard lo recibe al publicar la versión
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en dashboard/ | evidence: typecheck OK, 1106/1106 tests, build OK

## Assumptions
- [x] El cambio de la librería va en una rama de /Users/marta/Proyectos/design-system y el dashboard la consume por versión nueva (o enlace local mientras validas); publicar en npm lo decides tú | confirmed: Marta 2026-12-17
- [x] Solo se migran a Phosphor los iconos de ThreadDrawer; el resto de la app sigue con Material hasta otra tarea | confirmed: Marta 2026-12-17
- [x] Los chips de la franja usan los datos que ya carga el drawer (labels, colas, evaluaciones) | confirmed: Marta 2026-12-17

## Next step
Persona valida visualmente; después `/confirm` y `/accept`. Publicar `@martia_es/css` con la rama feat/compact-buttons y subir la versión en el dashboard.

## History
