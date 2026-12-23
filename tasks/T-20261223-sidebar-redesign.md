---
id: T-20261223-sidebar-redesign
status: in_progress
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/components/ExperimentSelect.vue
  - dashboard/src/ui/components/UserMenu.vue
  - dashboard/src/ui/components/AlertBell.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/
  - docs/ui-conventions.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-23
fingerprint: bab733d12f47
sessions: 19d48e15-04c5-4336-baed-dcf76edf10ce
---
# Rediseño del sidebar y la barra superior

## Request
"dame una idea para rediseñar el sidebar" / "no quiero solo un cambio de estructuración, sino también de
diseño para que se vea más profesional" / referencia LangSmith, "parecido a lo mío" / "me gustaría que
fuese el fondo blanco". Boceto aprobado ("ok"): artboard 152 del canvas de propuestas
(https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD).

## Clarifications
- Q: ¿Subo también el logo y el selector de experimento a la barra superior, como en el boceto? | A: Sí, como el boceto | by: Marta
- Q: Analytics y Evaluations tienen páginas dentro. ¿Cómo quieres que se vean? | A: Desplegables | by: Marta
- Q: ¿Añado un contador en Alerts & budget? | A: No, solo estilo | by: Marta
- Q: ¿Mantengo el botón para plegar el menú y dejarlo solo con iconos? | A: Sí | by: Marta

## Target shape
```
[logo MemTrace   ⇤] [WE weather-assistant ⇅]  título/migas …  [rango] [Live] [campana]   ← fondo blanco
 WE Overview        ┌──────────────────────────────────────────────┐
 ──────────         │ página actual (panel con línea fina,         │
 Conversations      │ esquinas redondeadas)                        │
 Sandboxes          │                                              │
 Analytics ›        │                                              │
 ──────────         │                                              │
 Review        12   │                                              │
 Prompts        2   │                                              │
 Evaluations ›      │                                              │
 ──────────         │                                              │
 Alerts & budget    │                                              │
 Security monitor   │                                              │
 ──────────         │                                              │
 Organization       │                                              │
 Assistants         │                                              │
 Model pricing      │                                              │
 Settings           │                                              │
 usuario            └──────────────────────────────────────────────┘
```
Filas de 32 px, texto de peso normal, activo a todo el ancho en teal claro. Plegado: solo iconos.
Las pestañas y la tabla del boceto eran relleno: el contenido de las páginas no cambia.

## Decisions
- Sin títulos Observe / Watch / Improve: separadores (boceto). Orden: Overview, observar, mejorar, vigilar.
- "Workspace" pasa a llamarse "Organization" (boceto). Assistants y Model pricing siguen en el menú.
- Solo dashboard; sin API ni dependencias nuevas. Sin degradados.

## Acceptance criteria
- [ ] En escritorio se ve como el boceto 152, con fondo blanco en menú y barra superior
- [ ] Cambiar de experimento desde la barra superior funciona
- [ ] Analytics y Evaluations se despliegan; plegar y desplegar el menú funciona
- [ ] Por debajo de 900 px el menú superpuesto funciona y no hay scroll horizontal a 375 px
- [ ] Los permisos ocultan las mismas entradas que antes
- [x] `npm run typecheck`, `npm test` y `npm run build` en verde | evidence: typecheck sin errores; 134 ficheros y 1186 tests pasan; build correcto

## Assumptions
- [ ] En móvil (<900 px) el selector de experimento va dentro del menú superpuesto, no en la barra
- [ ] La campana y los filtros siguen donde están en la barra superior; no se añade buscador global
- [ ] El icono de Overview es el avatar del experimento, como en el boceto
- [ ] El panel de contenido mantiene su fondo teal muy claro (las páginas no cambian); el blanco va en menú y barra
- [ ] En el menú, el usuario muestra solo foto y nombre; el correo queda en su desplegable
- [ ] La barra superior salta a dos filas si no cabe todo (ventanas estrechas de escritorio)

## Next step
Marta prueba en el navegador y da `/confirm` y `/accept`; después, fusión a main.

## History
