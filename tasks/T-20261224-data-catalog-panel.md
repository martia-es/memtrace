---
id: T-20261224-data-catalog-panel
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/pages/ChartCatalogPage.vue
  - dashboard/src/ui/components/ChartCatalogPanel.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/chart-catalog.test.ts
  - dashboard/tests/ui/chart-catalog-ux.test.ts
  - docs-site/platform/dashboard.md
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 39d9c21e7787
sessions: 5d24f2a8-87c9-4332-b3bd-604b72efb706
accepted_by: Marta
accepted_on: 2026-12-24
---
# Data catalog: lista y panel de detalle

## Request
«esta pantalla es muy fea, tenemos que mejorarla». Tras ver tres propuestas: «algo como la B mejor»
(artifact 6gwybELrAPkFbnt9C1XfUD, `project/CatalogoDatosB.dc.html`).

## Clarifications
- Q: Goal y estado final | A: «algo como la B mejor» (lista a la izquierda, panel de edición a la derecha) | by: Marta
- Q: ¿Qué muestra el panel, si no tenemos ejemplos de pasos ni «última vez visto»? | A: «Solo lo que hay (Recommended)»: veces visto, gráficas guardadas que lo usan y, en atributos, valores de ejemplo y visibilidad. Sin cambiar la API. | by: Marta
- Q: ¿Cómo se guarda al renombrar? | A: «Botón por elemento (Recommended)»: Save y Reset en el panel; un cambio sin guardar queda marcado y pendiente. | by: Marta
- Q: ¿Cambio también la ventana «Customize names» del builder? | A: «Solo la página (Recommended)» | by: Marta
- Q: ¿Cómo separo pasos de atributos? | A: «Dos pestañas (Recommended)»: Steps / Attributes con contador. | by: Marta

## Target shape
```
Data catalog                                      [ Search by name or code… ]
┌ Steps 12 | Attributes 18 ──┐ ┌ Recuperar información ───────────────────┐
│ Chain            1,779     │ │ retriever                                 │
│ Model calls      1,774     │ │ Name your team sees [Recuperar informa…]  │
│ ▶Recuperar inf.    111  •  │ │ Times seen 111     Used in 2 saved charts │
│ Guardrail            6     │ │ (atributos: Visibility y valores ejemplo) │
│ …                          │ │                        [Reset] [Save]     │
└────────────────────────────┘ └───────────────────────────────────────────┘
```

## Decisions
- Componente nuevo `ChartCatalogPanel.vue` solo para la página; `ChartCatalogTable.vue` sigue para la ventana del builder.
- Sin cambios de API: «gráficas que lo usan» sale de `listCustomMetrics`; los ejemplos, de `getAttributeValues`.
- Controles de la librería (`Card`, `TabBar`/`SegmentedControl`, `TextInput`, `Select`, `Button`, `Pill`).
- Sin ADR: es una pantalla, no una decisión de arquitectura.

## Acceptance criteria
- [x] Pestañas Steps / Attributes con contador y buscador por nombre o código | evidence: tests/ui/chart-catalog-ux.test.ts, en verde
- [x] Al elegir un elemento, el panel muestra nombre editable, código, veces visto y gráficas guardadas que lo usan | evidence: test «which saved charts use the item», en verde
- [x] En atributos, el panel permite cambiar la visibilidad y muestra valores de ejemplo; «Show hidden details» sigue disponible | evidence: ChartCatalogPanel.vue (Select, ejemplos, Show hidden details); test de visibilidad en verde; ejemplos sin test
- [x] Save y Reset por elemento; un cambio sin guardar se marca en la lista, se conserva al cambiar de elemento y avisa al cerrar la pestaña | evidence: tests «saves it with its own button» y «keeps an unsaved edit», en verde; aviso al cerrar en ChartCatalogPage.vue
- [x] Sin `catalog:manage`, solo lectura | evidence: test «is read-only», en verde
- [x] A 375 px no hay scroll horizontal (se apilan lista y panel) | evidence: Marta respondió «ok» al plan de pruebas, que incluía estrechar la ventana (no verificado por mí)
- [x] `npm run typecheck`, `npm test` y `npm run build` en verde | evidence: typecheck sin errores; 1222/1222 con --maxWorkers=3 --testTimeout=30000 (carga de la máquina >150); build correcto

## Assumptions
- [x] Por defecto queda seleccionado el primer elemento de la pestaña | confirmed: Marta 2026-12-24
- [x] Los `guardrail.*` se listan sueltos, sin agrupar | confirmed: Marta 2026-12-24
- [x] No muestro ejemplos de pasos ni «última vez visto» | confirmed: Marta 2026-12-24
- [x] La lógica de carga y guardado está repetida entre `ChartCatalogPanel` y `ChartCatalogTable`; el modo `manual` de la tabla ya no lo usa nadie (queda por limpiar) | confirmed: Marta 2026-12-24
- [x] El panel tiene un botón Discard y muestra como mucho 5 valores de ejemplo | confirmed: Marta 2026-12-24

## Next step
`/confirm` y `/accept` de Marta; después, fusión a main.

## History
- 2026-12-24: definida tras tres propuestas en el artifact.
