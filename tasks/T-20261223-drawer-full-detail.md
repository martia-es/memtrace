---
id: T-20261223-drawer-full-detail
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/ThreadDrawer.vue
  - dashboard/src/ui/components/TraceCompareDrawer.vue
  - dashboard/src/ui/components/ThreadTechnicalPane.vue
  - dashboard/src/ui/components/ThreadBusinessPane.vue
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/domain/thread-drawer.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/tests/domain/thread-drawer.test.ts
  - dashboard/tests/ui/conversations.test.ts
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 3650d85d59c0
sessions: 03cc43a4-6f50-4012-a921-69b54905bf95
accepted_by: Marta
accepted_on: 2026-12-23
---
# Quitar el selector "Detalle": siempre Completo

## Request
"Borra la parte de DETAIL, no la quiero, siempre se va a mostrar FULL".

## Clarifications
- Q: ¿Se quita en el panel de la conversación y también en el de comparar dos trazas? | A: De los dos (Recomendado) | by: Marta

## Target shape
Antes: `Vista [Técnica | Negocio]   Detalle [Resumen | Completo]`
Después: `Vista [Técnica | Negocio]`

El panel de comparar pierde el selector. Árbol técnico con todos los spans y vista de negocio con los pasos de la respuesta, siempre.

## Decisions
- Se elimina también la lógica de "summary" (`DrawerDetail`, parámetro `?detail=`, textos i18n), no solo el botón. Un enlace antiguo con `?detail=summary` se ve completo.

## Acceptance criteria
- [x] No aparece el selector Detalle en ninguno de los dos paneles | evidence: `conversations.test.ts` comprueba que no existe; grep de `threadDrawer.(detail|summary|full)` y `compare-(summary|full)` sin resultados
- [x] Vista técnica y de negocio muestran siempre el detalle completo, también con un solo thread y con `?detail=summary` | evidence: la lógica de summary y la lectura de `?detail=` ya no existen; `npm test` 1212 passed
- [x] `npm run typecheck`, `npm test` y `npm run build` en `dashboard/` pasan | evidence: typecheck sin errores, 136 ficheros / 1212 tests passed, build ✓
- [x] `docs-site/platform/dashboard.md` no menciona el selector | evidence: líneas 42, 43 y 46 actualizadas

## Assumptions
- [x] Borrar el código de "summary" en lugar de solo ocultar el selector | confirmed: Marta 2026-12-23

## Next step
Marta: `/confirm` y `/accept`; después fusionar a main.

## History
