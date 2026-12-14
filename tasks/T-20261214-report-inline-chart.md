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
  - dashboard/src/ui/custom-metric-chart-option.ts
  - dashboard/src/ui/chart-theme.ts
  - dashboard/tests/ui/custom-metric-chart-option.test.ts
  - dashboard/src/ui/components/TabBar.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/report-view.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 55ad7be1b746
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
- Q: ¿Programo la vista del informe como en la propuesta «Reports · view» (botones minimalistas como la app, cifras y gráficas centradas, tendencia y comparación en los KPI, paleta del donut, tabla de desglose)? | A: «venga vale, me gusta, vamos a hacerlo asi!» | by: Marta
- Q: ¿Qué falla al renombrar una pestaña? | A: «esta muy mal hecho no se entiende que voy a modificar el nombre de la tab» | by: Marta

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

Vista del informe (propuesta: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD#artboard-InformesVista)
```
test ✎                        [Send by email] [Edit layout] [Delete]
Prueba de informe
│   título KPI   │   título KPI   │   blanco, centrado, cifra en negro,
│     1,29 s     │     1.284      │   tendencia en gris y
│   ~~~~~~~~~~   │   ~~~~~~~~~~   │   «▼ 12% vs previous period»
┌ Tool calls (centrado) ┐ ┌ Model calls over time ┐
│  donut con total      │ │  barras/líneas        │   misma paleta:
│  tabla de desglose    │ │  leyenda              │   verde, coral, ámbar
```

Renombrar una pestaña: el lápiz (o doble clic) convierte la propia pestaña en un campo con su nombre seleccionado; Enter o salir del campo guarda, Esc cancela.
```
antes:   [Tab 1] [ Tab name     ] ✓  + Tab
después: [ Tab 1▌ ]  ✎  + Tab
```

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
- [ ] La vista del informe sigue la propuesta «Reports · view»: KPI con tendencia y comparación, gráficas con título centrado, total y desglose
- [ ] Al renombrar, el campo ocupa el sitio de la propia pestaña

## Assumptions
- [ ] La gráfica nueva queda guardada en Charts aunque luego se pulse «Cancel» en el informe
- [ ] En «+ KPI» no hay «Split by» ni preguntas con desglose, porque una cifra no se reparte
- [ ] El enlace «Manage all names and details» no aparece en el panel: sacaría del informe y se perderían los cambios
- [ ] El ancho elegido no se recuerda al cerrar el panel
- [ ] Los informes ya guardados conservan sus posiciones y tamaños
- [ ] Las gráficas nuevas entran más altas (6 filas en vez de 4)
- [ ] El diseño nuevo se aplica solo a los informes; Charts y el correo se quedan como están
- [ ] Cada KPI es una tarjeta con su borde (no una franja única), porque en el informe se mueven y redimensionan por separado

## Next step
Renombrado de pestañas en el sitio programado (typecheck, build y 1048 tests). Marta lo prueba en el navegador; después se marcan los criterios y se fusiona.

## History
