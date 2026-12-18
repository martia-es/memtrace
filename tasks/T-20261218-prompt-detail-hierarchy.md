---
id: T-20261218-prompt-detail-hierarchy
status: done
phase: Prompts (UI del detalle de un prompt)
review: human
files:
  - dashboard/src/ui/pages/PromptDetailPage.vue
  - dashboard/src/ui/components/PromptVersionList.vue
  - dashboard/src/ui/components/PromptEditor.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs-site/
  - tasks/T-20261218-prompt-detail-hierarchy.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: a2a042aa2623
sessions: 1d07ff54-2c7e-4171-b9c5-c22a6e676a8a
accepted_by: Marta
accepted_on: 2026-12-18
---
# Detalle de prompt: jerarquía visual

## Request
"Hay demasiada información y poca jerarquía visual en esta pantalla": entornos con su versión y «Request approval» pegado a «Edit as new version»; Custom Tags poco visibles (icono de etiqueta y rediseño); el editor, lo más importante, no se ve bien; el panel derecho (Variables/Includes) no tiene importancia. Referencia: LangSmith.

## Clarifications
- Q: ¿Dónde van los entornos? | A: Columna izquierda, sobre las versiones (como LangSmith) | by: Marta
- Q: ¿Cómo se separa «Request approval»? | A: Dentro de la tarjeta de pro | by: Marta
- Q: ¿Cómo se rediseñan los custom tags? | A: Chips con icono de etiqueta bajo el título de la versión | by: Marta
- Q: ¿Qué se hace con Variables/Includes? | A: Editor a todo el ancho; Variables/Includes en una línea colapsable debajo | by: Marta
- Q: ¿Propuesta de UI previa? | A: Ok a la propuesta 149 del lienzo (https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD) | by: Marta

## Target shape
Mock: propuesta 149 del lienzo.
- Izquierda: tarjetas dev/pre/pro (versión, estado, «⋯» con su panel en línea; pro lleva «Pedir aprobación» dentro), debajo la línea de versiones.
- Derecha: hash grande + marcas + «Editar como nueva versión» (única acción primaria), tags como chips con icono de etiqueta, pestañas, editor a todo el ancho, barra fina Variables · Incluye · Lo lee + «Ver dependencias».
- Sin cambios de API, rutas ni contratos; mismos `data-testid`.

## Decisions
- Solo se mueve y restyla lo existente; no hay lógica nueva (Clarifications 1-4).
- Se usan los componentes de `dashboard/src/ui/components/` (regla del proyecto); sin gradientes (memoria).
- Se actualiza §5 de `docs/ui-conventions.md`; no hace falta ADR.

## Acceptance criteria
- [x] Entornos en la columna izquierda y «Pedir aprobación» dentro de la tarjeta de pro | evidence: `PromptDetailPage.vue`, `.env-box` en `<aside class="side">`, botón `.env-promote` dentro de `.env-card` (revisado en el código; no en el navegador)
- [x] Tags como chips con icono de etiqueta | evidence: `.tag-chip` con `<svg class="tag-ico">` en `<section class="tags">` bajo la cabecera de versión (revisado en el código)
- [x] Editor a todo el ancho y Variables/Includes en barra fina | evidence: `.content-grid` en una columna, `.props` en fila; código a 15 px (revisado en el código)
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: typecheck limpio; 126 ficheros / 1138 tests pasan; build OK
- [ ] Verificado en el navegador | evidence: NO hecho; la extensión de Chrome no estaba conectada. Lo comprueba Marta con el plan de pruebas

## Next step
Marta valida en el navegador (plan de pruebas en el chat); luego `/confirm`, `/accept` y fusión a main.

## History
