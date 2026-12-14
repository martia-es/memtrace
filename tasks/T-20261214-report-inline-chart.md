---
id: T-20261214-report-inline-chart
status: in_progress
phase: Dashboard UX
files:
  - dashboard/src/ui/components/MetricReportView.vue
  - dashboard/src/ui/components/CustomChartsPanel.vue
  - dashboard/src/ui/components/SideDrawer.vue
  - dashboard/src/domain/custom-chart-vocabulary.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/report-view.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 44d427cc1e63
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

## Target shape
```
| informe (detrás)      | Add a chart / Add a KPI                      [x] |
|                       | [ Saved ] [ Create new ]                         |
|                       | preguntas preparadas      | vista previa         |
|                       | I want to see / Measured  | cifra, comparación,  |
|                       | Split by / Only when      | aviso de atípicos    |
|                       | Customize names           | [Save and add]       |
```
Panel lateral derecho, casi todo el ancho (hasta 1000 px); en pantallas estrechas se apila.
En «+ KPI» salen solo preguntas que responden con una cifra, para cada paso que tengas (cuántas veces ocurre, cuántas falla), y no hay «Split by».
En «+ Saved chart» salen todas las preguntas, como en Charts.
El panel tiene scroll y se ensancha o estrecha arrastrando su borde izquierdo.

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

## Assumptions
- [ ] La gráfica nueva queda guardada en Charts aunque luego se pulse «Cancel» en el informe
- [ ] En «+ KPI» no hay «Split by» ni preguntas con desglose, porque una cifra no se reparte
- [ ] El enlace «Manage all names and details» no aparece en el panel: sacaría del informe y se perderían los cambios
- [ ] El ancho elegido no se recuerda al cerrar el panel

## Next step
Preguntas de cifra y panel redimensionable implementados (typecheck, build y 461 tests). Marta lo prueba en el navegador; después se marcan los criterios y se fusiona.

## History
