---
id: T-20261214-report-inline-chart
status: in_progress
phase: Dashboard UX
files:
  - dashboard/src/ui/components/MetricReportView.vue
  - dashboard/src/ui/components/CustomChartsPanel.vue
  - dashboard/src/ui/components/SideDrawer.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/report-view.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 774680d00c1f
sessions: 06b81b37-377c-4a0e-9d6f-742a30797401
---
# Create a chart from inside the report editor

## Request
Marta: «es muy lento entonces, tengo que estar constantemente cambiando entre Charts y Reports».

## Clarifications
- Q: ¿Que «+ KPI» y «+ Saved chart» abran un panel dentro del informe para elegir una gráfica guardada o crear una nueva ahí (queda también en Charts)? ¿Preparo antes la propuesta visual? | A: «sin propuesta, hazlo» | by: Marta
- Q: Tras probar el diálogo, ¿qué cambia? | A: «no me gusta porque necesito que se abra como sidebar a la derecha y que aparezcan todas las ayudas / builder que ya tenemos en CHarts» | by: Marta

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
En «+ KPI» salen las preguntas que responden con una sola cifra y no hay «Split by».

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

## Assumptions
- [ ] La gráfica nueva queda guardada en Charts aunque luego se pulse «Cancel» en el informe
- [ ] En «+ KPI» no hay «Split by» ni preguntas con desglose, porque una cifra no se reparte
- [ ] El enlace «Manage all names and details» no aparece en el panel: sacaría del informe y se perderían los cambios

## Next step
Panel lateral implementado (typecheck, build y 130 tests). Marta lo prueba en el navegador; después se marcan los criterios y se fusiona.

## History
