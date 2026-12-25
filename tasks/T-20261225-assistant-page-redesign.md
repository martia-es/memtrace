---
id: T-20261225-assistant-page-redesign
status: done
phase: Fase 1 (Trace, dashboard)
review: human
files:
  - dashboard/src/ui/pages/AssistantDetailPage.vue
  - dashboard/src/ui/components/assistants/
  - dashboard/src/domain/
  - dashboard/src/ui/i18n/
  - dashboard/src/styles/app.css
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs/adrs/governance/adr-053-assistant-registry-data-model.md
  - docs-site/platform/assistants.md
approved_by: Marta
approved_on: 2026-12-25
fingerprint: 5da75e8e14c1
sessions: bd09329a-aaf0-4d29-8d5a-1b8d3e3295e0
accepted_by: Marta
accepted_on: 2026-12-25
---
# Ficha del asistente con menos carga y más color

## Request
«esta pantalla me parece que tiene demasiada carga visual y es dificil de ver». Sobre la propuesta 170 (sobria): «ha perdido mucho encanto visual». Sobre la 171: «algo asi mejor si!».

## Clarifications
- Q: Si un asistente tiene DEV, PRE y PRO, ¿cómo los mostramos en la cabecera? | A: Una fila por entorno | by: Marta
- Q: ¿Qué ponemos en la tarjeta coral cuando no hay nada pendiente? | A: Tarjeta verde «Todo en orden» | by: Marta
- Q: ¿Cómo se abren «Qué cambió» y «Por qué fallan las ejecuciones»? | A: Panel lateral | by: Marta
- Q: ¿Dónde ponemos «Quién puede llamarlo»? | A: Panel lateral | by: Marta

Áreas ya cubiertas: objetivo y aspecto (Request y propuesta 171); contrato público, no aplica (solo cambia el dashboard, la API no se toca); dependencias, los worktrees abiertos no cambian estos componentes; riesgos, no se borran datos ni hay coste.

## Target shape
Propuesta 171, `AsistenteFichaViva`, en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

```
┌ turquesa ─────────────────────────────┐ ┌ coral ───────────────┐
│ [icono] weather-assistant   [Chat][⋯] │ │ 3                    │
│ Responsable · Riesgo · Personas       │ │ connections waiting  │
│ DEV ▮▮▮▮▮▮ 11%  8 ms  2 people    [⋯] │ │ for your OK          │
│ PRE ▮▮▮▮▮▮ 99%  …                 [⋯] │ │ [Review them]        │
│ PRO ▮▮▮▮▮▮ 100% …                 [⋯] │ │ (verde si todo bien) │
└───────────────────────────────────────┘ └──────────────────────┘
                                            Periodo [This month ▾]
[Reliability] [Cost] [Answer quality] [Security]   icono, cifra, barra
┌ What it connects to ──────────────────┐ ┌ From failure to fix ─┐
│ fichas con icono; coral = por revisar │ │ barras por paso      │
└───────────────────────────────────────┘ │ Causes and changes → │
                                          └──────────────────────┘
Paneles laterales: accesos de un entorno · causas y cambios
```

## Decisions
- Una fila por entorno, tarjeta verde sin avisos y dos paneles laterales (Clarifications).
- Sigue siendo una sola vista sin pestañas (ADR-053). Se amplía ese ADR; no se crea otro.
- No se pierde ninguna función actual: lo que no se ve de entrada queda en un menú o un panel.
- Colores planos con los tokens `--mt-*` y componentes de `dashboard/src/ui/components/`.

## Acceptance criteria
- [x] La cabecera muestra una fila por entorno con barras de 24 h, disponibilidad, latencia y accesos | evidence: test «shows one row per environment…» y captura a 1360 px con tres entornos
- [x] La tarjeta de avisos es coral con conexiones por revisar, entornos caídos o alertas activas, y verde sin nada pendiente | evidence: tests de `attentionItems` y «the attention card is green…»; capturas con pendientes, con PRO caído y sin nada
- [x] Cuatro cifras con icono; hay barra solo cuando el dato es un porcentaje real | evidence: test «has a bar only when the figure is a real percentage» y captura
- [x] Las conexiones salen en fichas, las pendientes primero, y se pueden aprobar y bloquear | evidence: tests de aprobar, bloquear y vincular en assistants.test.ts
- [x] Los accesos y las causas y cambios se abren en un panel lateral | evidence: tests de los dos paneles y capturas
- [x] Siguen disponibles: desplegar, chat, sincronizar, editar, añadir entorno, CI, repositorio, riesgo, personas, trazas, declarar conexión, buscar tools, destinatarios de avisos, rango de llamadas y evidencia | evidence: tests de menús, permisos y despliegue; añadir entorno, declarar, buscar tools, CI y repositorio, comparando el código con la versión anterior
- [x] Un asistente sin entornos conserva la guía de primeros pasos | evidence: test «guides the setup…» y captura
- [x] Se lee bien en modo oscuro y no hay scroll horizontal a 375 px | evidence: capturas en claro y oscuro a 1360 y 375 px; el documento no es más ancho que la ventana
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: typecheck sin errores, 1253 tests pasan, build correcto

## Assumptions
- [x] Las alertas dejan de tener su propia cifra: las activas van a la tarjeta de avisos y «ninguna activa» se lee en Security | confirmed: Marta 2026-12-25
- [x] Editar, repositorio, CI, personas y trazas van en el «⋯» de la cabecera; desplegar, sincronizar, editar y detalles, en el «⋯» de cada entorno | confirmed: Marta 2026-12-25
- [x] El botón Chat de la cabecera abre producción si se puede hablar con ella; si no, el primer entorno disponible | confirmed: Marta 2026-12-25
- [x] Bloquear, evidencia, quitar declaración y vincular al catálogo van en el «⋯» de cada conexión; Approve queda a la vista | confirmed: Marta 2026-12-25
- [x] El icono del asistente es genérico, igual para todos; el sol y nube del diseño era solo un ejemplo | confirmed: Marta 2026-12-25
- [x] La tarjeta de avisos también se pone coral si falla más del 5 % de las ejecuciones del periodo; si no, diría «Todo en orden» junto a «Algunas ejecuciones están fallando» | confirmed: Marta 2026-12-25
- [x] El estado general (Sano, Caído en PRO, Sin desplegar) pasa a la cabecera, junto al responsable; los nombres y roles del equipo se leen al pasar el ratón por las fotos | confirmed: Marta 2026-12-25

## Next step
Marta prueba la rama. La página se vio pintada en Chrome con datos de ejemplo, no con los del clúster: la extensión de Chrome no conectaba.

## History
