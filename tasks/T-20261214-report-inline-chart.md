---
id: T-20261214-report-inline-chart
status: in_progress
phase: Dashboard UX
files:
  - dashboard/src/ui/components/MetricReportView.vue
  - dashboard/src/ui/components/CustomChartsPanel.vue
  - dashboard/src/ui/components/SideDrawer.vue
  - dashboard/src/domain/custom-chart-vocabulary.ts
  - dashboard/src/ui/components/ReportAddBlock.vue
  - dashboard/src/ui/components/ReportBlockCard.vue
  - dashboard/src/domain/report-layout.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/report-view.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: cc61e1155c68
sessions: 06b81b37-377c-4a0e-9d6f-742a30797401
---
# Create a chart from inside the report editor

## Request
Marta: «es muy lento entonces, tengo que estar constantemente cambiando entre Charts y Reports».

## Clarifications
- Q: ¿Que «+ KPI» y «+ Saved chart» abran un panel dentro del informe para elegir una gráfica guardada o crear una nueva ahí (queda también en Charts)? ¿Preparo antes la propuesta visual? | A: «sin propuesta, hazlo» | by: Marta
- Q: Tras probar el diálogo, ¿qué cambia? | A: «no me gusta porque necesito que se abra como sidebar a la derecha y que aparezcan todas las ayudas / builder que ya tenemos en CHarts» | by: Marta
- Q: En «+ KPI» faltan las preguntas que reparten el resultado, ¿qué hago? | A: «que aparezcan solo las preguntas de ese tipo de chart» | by: Marta
- Q: ¿Cómo quieres ampliar el panel lateral? | A: «Arrastrar el borde» | by: Marta
- Q: ¿Te encaja la propuesta «Reports · cleaner editor» del artifact (secciones como cajas con su «+ Add block», KPIs en fila, gráficas de dos en dos, panel lateral en una columna y 3 pasos)? | A: «me gusta» | by: Marta
- Q: ¿Cómo deben verse las secciones del informe? | A: «Las secciones no son secciones comprimibles, se separan por un titulo (h1) grande, pero no se pueden comprimir» | by: Marta

## Target shape
Propuesta aprobada: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD#artboard-InformesEditorLimpio
```
Editor
  título                                   [Cancel] [Save layout]
  Tab 1 ✎   + Tab                          (el nombre se edita en el sitio)
  ┌ Volume ✎                        ↑ ↓ ⋯ ┐
  │ [KPI][KPI][KPI][KPI]                   │
  │ [gráfica      ][gráfica      ]         │
  │ ┄┄┄┄┄┄┄┄┄ + Add block ┄┄┄┄┄┄┄┄┄        │  → menú: Chart · KPI · Text
  └────────────────────────────────────────┘
               + Add section
Panel lateral (una columna, «Save and add» fijo abajo)
  [Create new] [Saved]
  1 · pregunta   2 · ajustes   3 · vista previa y nombre
```

Al ver el informe, cada sección con nombre se separa con un título grande y no se puede plegar; el texto del editor deja de decir que es plegable.

## Decisions
- Se reutiliza `CustomChartsPanel` en modo incrustado (sin cabecera ni lista de guardadas); no se duplica el constructor.
- El panel lateral es un componente `SideDrawer.vue` en `dashboard/src/ui/components/`.
- Sin cambios de API ni de datos.

## Acceptance criteria
- [ ] Desde «+ KPI» se crea una cifra y aparece en el informe sin salir de él
- [ ] Desde «+ Saved chart» se crea una gráfica y aparece en el informe sin salir de él
- [ ] La gráfica creada aparece también en Analytics → Charts
- [ ] Elegir una gráfica ya guardada sigue funcionando
- [ ] La página Charts se comporta igual que antes
- [ ] El diálogo es un panel lateral derecho
- [ ] El panel tiene las preguntas preparadas, todos los pasos del constructor, la vista previa y «Customize names»
- [ ] «+ KPI» ofrece preguntas de una cifra para todos los pasos con datos
- [ ] El panel se ensancha arrastrando el borde y el contenido tiene scroll
- [ ] El editor sigue la propuesta: secciones en cajas, «+ Add block» por sección, sin el panel «Add a block» ni el selector de sección
- [ ] Los bloques nuevos entran con tamaño KPI 3/12, gráfica 6/12 y texto 12/12
- [ ] Las secciones no se pliegan y su título es grande

## Assumptions
- [ ] La gráfica nueva queda guardada en Charts aunque luego se pulse «Cancel» en el informe
- [ ] En «+ KPI» no hay «Split by» ni preguntas con desglose, porque una cifra no se reparte
- [ ] El enlace «Manage all names and details» no aparece en el panel: sacaría del informe y se perderían los cambios
- [ ] El ancho elegido no se recuerda al cerrar el panel
- [ ] Los informes ya guardados conservan sus posiciones y tamaños
- [ ] Las gráficas nuevas entran más altas (6 filas en vez de 4)

## Next step
Editor y panel rehechos según la propuesta (typecheck, build y tests). Marta lo prueba en el navegador; después se marcan los criterios y se fusiona. Fuera: que el bloque de texto crezca solo al escribir (salía en la maqueta).

## History
