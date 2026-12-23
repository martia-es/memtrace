---
id: T-20261223-catalog-in-sidebar
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/layouts/MainLayout.vue
  - dashboard/src/ui/pages/MetricsPage.vue
  - dashboard/src/ui/pages/ChartCatalogPage.vue
  - dashboard/tests/ui/
  - docs/ui-conventions.md
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: acef51fb5746
sessions: aba1b9b2-eb15-45b6-b024-5492640bfddf
accepted_by: Marta
accepted_on: 2026-12-23
---
# Catálogo de datos en el menú lateral

## Request
"fijate en el boton de "Catalogo de datos" no me gusta que esté ahí ubicado"

## Clarifications
- Q: ¿Dónde ponemos «Catálogo de datos»? | A: En el menú lateral | by: Marta

## Target shape
```
Analítica
  Patrones
  Informes            [descripción ....................] [+ Nuevo informe]
  Catálogo de datos
```
Migas de la página del catálogo: `Analítica / Catálogo de datos`.

## Decisions
- Tercer hijo de Analítica en `NAV`; se quita el botón de Informes (respuesta de Marta).

## Acceptance criteria
- [x] El menú muestra Analítica > Catálogo de datos y queda marcado al abrirlo | evidence: prueba nueva en `responsive-menu.test.ts`, en verde (no visto en navegador)
- [x] Informes ya no tiene el botón | evidence: botón `catalog-link` eliminado de `MetricsPage.vue` (no visto en navegador)
- [x] `npm run typecheck`, `npm test` y `npm run build` del dashboard pasan | evidence: typecheck sin errores, 1215/1215 pruebas, build correcto

## Assumptions
- [x] Las migas del catálogo dejan de pasar por «Informes» | confirmed: Marta 2026-12-23
- [x] La entrada la ve cualquiera que vea Informes (sin `catalog:manage` la página es de solo lectura) | confirmed: Marta 2026-12-23

## Next step
Marta da `/confirm` y `/accept`; después, fusión a main.

## History
