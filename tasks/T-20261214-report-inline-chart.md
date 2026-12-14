---
id: T-20261214-report-inline-chart
status: in_progress
phase: Dashboard UX
files:
  - dashboard/src/ui/components/MetricReportView.vue
  - dashboard/src/ui/components/CustomChartsPanel.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/report-view.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: d7f42606fe52
sessions: 06b81b37-377c-4a0e-9d6f-742a30797401
---
# Create a chart from inside the report editor

## Request
Marta: «es muy lento entonces, tengo que estar constantemente cambiando entre Charts y Reports».

## Clarifications
- Q: ¿Que «+ KPI» y «+ Saved chart» abran un panel dentro del informe para elegir una gráfica guardada o crear una nueva ahí (queda también en Charts)? ¿Preparo antes la propuesta visual? | A: «sin propuesta, hazlo» | by: Marta

## Target shape
```
+ KPI / + Saved chart  →  diálogo ancho
  [ Saved ] [ Create new ]
  Saved:      lista de gráficas guardadas (como hoy)
  Create new: el constructor de Charts (preguntas, filtros, vista previa)
              botón «Save and add» → guarda la gráfica y coloca el bloque
```
Sin gráficas guardadas, el diálogo se abre directamente en «Create new».
En «+ KPI» la gráfica nueva es siempre de tipo «Single number».

## Decisions
- Se reutiliza `CustomChartsPanel` en modo incrustado (sin cabecera ni lista de guardadas); no se duplica el constructor.
- Sin cambios de API ni de datos.

## Acceptance criteria
- [ ] Desde «+ KPI» se crea una cifra y aparece en el informe sin salir de él
- [ ] Desde «+ Saved chart» se crea una gráfica y aparece en el informe sin salir de él
- [ ] La gráfica creada aparece también en Analytics → Charts
- [ ] Elegir una gráfica ya guardada sigue funcionando
- [ ] La página Charts se comporta igual que antes

## Assumptions
- [ ] La gráfica nueva queda guardada en Charts aunque luego se pulse «Cancel» en el informe
- [ ] En el constructor incrustado no se muestra la gestión de nombres («Customize names»)

## Next step
Implementado (typecheck, build y tests de las 4 suites afectadas: 29/29; en la suite completa 6 fallan por el timeout de 5 s y pasan con 30 s). Marta lo prueba en el navegador; después se marcan los criterios y se fusiona.

## History
