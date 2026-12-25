---
id: T-20261225-assistant-page-calm
status: done
phase: Fase 1 (Trace, dashboard)
depends_on: T-20261225-assistant-page-redesign
review: human
files:
  - dashboard/src/ui/pages/AssistantDetailPage.vue
  - dashboard/src/ui/components/assistants/
  - dashboard/src/ui/i18n/
  - dashboard/src/styles/app.css
  - dashboard/tests/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-25
fingerprint: 6ac9b40f5a02
sessions: bd09329a-aaf0-4d29-8d5a-1b8d3e3295e0
accepted_by: Marta
accepted_on: 2026-12-25
---
# Ficha del asistente: menos color, acorde con el resto

## Request
«vamos a hacer unos ajustes porque hay demasiado color y no encaja muy bien con el resto de la estetica»

## Clarifications
- Q: ¿Te encaja el tablero 174 (tarjetas blancas, turquesa como único color de marca, los demás colores solo para estado), o quieres conservar algún toque de color más, por ejemplo en la tarjeta de avisos? | A: asi mejor | by: Marta

Áreas ya cubiertas: objetivo y aspecto (Request y tablero 174); contrato público, no aplica (solo estilos del dashboard); dependencias, el rediseño anterior ya está en main; riesgos, no se borran datos ni hay coste.

## Target shape
Tablero 174, `AsistenteFichaEquilibrada`, en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

| Pieza | Antes | Después |
|---|---|---|
| Cabecera | fondo turquesa oscuro, icono coral | tarjeta blanca con borde, icono turquesa suave, Chat turquesa |
| Barras de salud | verde claro y coral sobre oscuro | verde, ámbar y rojo de estado sobre blanco, más bajas |
| Avisos | bloque coral o verde entero | tarjeta blanca; número en coral, o tic verde con «Todo en orden» |
| Cifras | un color distinto por icono y barra | icono y barra turquesa; ámbar o rojo solo si algo va mal |
| Conexiones | fichas con fondo coral o turquesa | fichas blancas con borde; chip coral si está por revisar |
| Embudo | cuatro colores | todo turquesa, barras más finas |

## Decisions
- Se mantiene la distribución, los menús, los paneles y los textos del rediseño anterior; solo cambia el aspecto (tablero 174).
- El color distinto del turquesa solo indica estado (tablero 174).
- Se quitan los tokens `--mt-hero-*`, que dejan de usarse.

## Acceptance criteria
- [x] Cabecera, avisos, cifras, conexiones y embudo son tarjetas blancas con borde fino, como en el tablero 174 | evidence: capturas a 1360 px con pendientes, con PRO caído, sin avisos y sin entornos
- [x] Verde, ámbar, rojo y coral solo aparecen para indicar estado | evidence: capturas; retirados los tokens de cabecera y los colores por cifra y por paso del embudo
- [x] Siguen funcionando los mismos menús, paneles y acciones (los tests existentes pasan sin cambiar lo que comprueban) | evidence: 1253 tests pasan sin modificar ninguno
- [x] Se lee bien en modo oscuro y no hay scroll horizontal a 375 px | evidence: capturas en claro y oscuro a 1360 y 375 px; el documento no es más ancho que la ventana
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: typecheck sin errores, 1253 tests pasan, build correcto

## Assumptions
- [x] Una conexión por revisar muestra a la vez el chip «Por revisar» y el botón Aprobar, como en el tablero | confirmed: Marta 2026-12-25

## Next step
Marta la ve en marcha. Las capturas son con datos de ejemplo, no con los del clúster.

## History
