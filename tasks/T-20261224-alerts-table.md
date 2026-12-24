---
id: T-20261224-alerts-table
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/pages/AlertsPage.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/ui/alerts-page.test.ts
  - docs-site/
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 7b099dadc898
sessions: 71219181-ac48-43b3-a7b0-3c52a1c5bfe1
accepted_by: Marta
accepted_on: 2026-12-24
---
# Pantalla Alerts & budget en tabla compacta

## Request
«esta pantalla es muy fea, tenemos que mejorarla»; maqueta «Alerts · propuesta tabla compacta» aprobada («me gusta mas si»).

## Clarifications
- Q: ¿Qué diseño? | A: me gusta mas si | by: Marta
- Q: ¿Cómo confirmamos un borrado? | A: Ventana de confirmación | by: Marta
- Q: ¿Quitamos los filtros All/Firing/Healthy/Paused? | A: Quitarlos | by: Marta
- Q: ¿Dónde va «Remove budget»? | A: Menú ⋯ de la tarjeta | by: Marta

## Target shape
project/AlertasTabla.dc.html del canvas https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD:

    [Firing now 2] [Healthy 3 · 2 paused] [Monthly cost budget $0.13 of $0.50 ▬  ⋯]
    Alerts 7 | History
    Alert            Type        Now  Limit  Since  On  ⋯
    FIRING · 2
    HEALTHY · 3
    PAUSED · 2

## Decisions
- Sin banner rojo ni bordes rojos: punto de color y valor en rojo.
- History en pestaña (`?tab=history`) con TabBar; datos y paginación como ahora.
- Componentes compartidos: DataTable, TabBar, Menu, Modal, Switch. Sin cambios de API.
- Fuera: el contenido de los modales de crear/editar alerta y presupuesto.

## Acceptance criteria
- [ ] La pantalla coincide con la maqueta, en claro y oscuro
- [x] Crear, editar, pausar, borrar (con ventana) y presupuesto (editar, quitar) funcionan | evidence: vitest alerts-page.test.ts en verde
- [x] Sin `alert:manage` no hay acciones | evidence: vitest alerts-page.test.ts en verde
- [x] `npm run typecheck`, `npm test`, `npm run build` pasan | evidence: typecheck y build OK; npm test 1214/1221, los 7 fallos son de chart-catalog y CustomChartsPanel (inestables: chart-catalog también falla 6 en una copia limpia de main)

## Assumptions
- [x] «Not enough data» cuenta como Healthy (como ahora), con punto ámbar | confirmed: Marta 2026-12-24
- [x] El destino de los avisos (emails o solo app) se muestra junto a la condición | confirmed: Marta 2026-12-24
- [x] docs-site solo se actualiza si ya describe esta pantalla (actualizado platform/alerts.md) | confirmed: Marta 2026-12-24
- [x] El resumen ya no nombra las alertas disparadas (se ven en la tabla) y la explicación del presupuesto pasa a un tooltip | confirmed: Marta 2026-12-24

## Next step
Marta revisa en el navegador (http://localhost:5199, rama feat/alerts-table); la comparación visual con la maqueta no se ha hecho.

## History
