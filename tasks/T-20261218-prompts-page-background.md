---
id: T-20261218-prompts-page-background
status: done
phase: Prompts (pulido de UI)
files:
  - dashboard/src/ui/pages/PromptsPage.vue
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 5bb209f4956f
sessions: 6cf2c74e-54f1-4fe2-9d0a-5e405b447d2f
accepted_by: Marta
accepted_on: 2026-12-18
---
# Fondo de la pantalla Prompts: tinte de página y blanco solo en cada componente

## Request
«esta UI tenemos que cambiarla porque fíjate que en el resto no hay tanto blanco, solo para cada componente». Captura de `/prompts`: toda la página es blanca (`--mt-card`) y solo se ve el tinte al final.

## Clarifications
- Q: ¿Cómo dejamos el fondo? | A: Tinte + 2 tarjetas (fondo de página tintado; tabla de prompts en tarjeta blanca; mapa de dependencias en tarjeta blanca) | by: Marta

## Target shape
```
.page            fondo --mt-bg (como Alertas y Assistants)
 ├─ cabecera, filtros y leyenda: sobre el tinte
 ├─ <Card padding="none"> tabla de prompts (DataTable bare) </Card>   ← blanca, borde fino
 └─ mapa de dependencias: su .canvas ya es blanca (--mt-card), sin cambios
```
Solo cambian `PromptsPage.vue` (fondo de `.page` y envolver la tabla en `Card` de `dashboard/src/ui/components/Card.vue`). Sin estilos nuevos de superficie.

## Decisions
- Fondo `--mt-bg` en `.page`, igual que `AlertsPage`/`AssistantsPage` (clarificación de Marta).
- La tabla usa el componente `Card` existente, no una caja propia (regla de `docs/ui-conventions.md`).

## Acceptance criteria
- [x] `/prompts` muestra fondo tintado y blanco solo en la tabla y el mapa de dependencias | evidence: `.page` usa `--mt-bg`, tabla en `Card`, mapa ya blanco (pendiente de verla en el navegador)
- [x] Los tests de `dashboard/tests/ui/prompt*` y `npm run typecheck` pasan | evidence: typecheck OK; vitest tests/ui/prompt 9 archivos, 155 tests OK

## Assumptions
- [x] El estado vacío (`welcome`) ya usa tarjetas blancas, así que queda sobre el tinte sin más cambios | confirmed: Marta 2026-12-18
- [x] La tabla sigue llevando la clase `prompt-table` y sus `data-testid` | confirmed: Marta 2026-12-18

## Next step
Marta valida en `/prompts`; luego `/confirm` y `/accept`.

## History
