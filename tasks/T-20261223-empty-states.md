---
id: T-20261223-empty-states
status: done
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/
  - dashboard/src/i18n/
  - dashboard/test/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: c7d5f4a079b9
sessions: f4ecb4f0-c043-4ea7-b80b-09d2c66e484c
accepted_by: Marta
accepted_on: 2026-12-23
---
# Un único formato para los estados vacíos

## Request
«Son distintas vistas que muestran la información diferente cuando no hay datos todavía. Todo tiene que estar estandarizado» (Sandboxes, Conversaciones, Alertas).

## Clarifications
- Q: ¿Qué formato único para las pantallas sin datos? | A: Centrado simple: tarjeta a lo ancho, icono, título, una frase y botones; la ayuda extra plegada debajo. | by: Marta
- Q: ¿Estandarizamos también los huecos pequeños dentro de paneles? | A: Todo: pantallas con el formato grande y paneles con una misma versión compacta. | by: Marta

## Target shape
Propuesta visual: artboard «Estados vacíos» en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

```
Pantalla                                Panel (compacto)
┌──────────────────────────────┐        ┌────────────────────┐
│            [icono]           │        │ Historial          │
│     Todavía no hay X         │        │    (icono)         │
│   Una frase que lo explica   │        │ Nada disparado aún │
│      [botón]  [botón]        │        └────────────────────┘
│ ──────────────────────────── │
│ ▸ Ayuda (plegada)            │
└──────────────────────────────┘
```

`EmptyState.vue` gana `variant` (`page` | `compact`) y los slots `actions` y `help`; las pantallas y paneles dejan sus estilos propios y lo usan.

## Decisions
- Un solo componente (`EmptyState`) con dos tamaños (clarificaciones 1 y 2).
- La leyenda y el código de Sandboxes y la guía de conexión de Conversaciones van en `help`, plegadas (clarificación 1).
- No cambian los textos ni cuándo aparece cada estado.

## Acceptance criteria
- [x] Sandboxes, Conversaciones, Alertas y Prompts sin datos usan `EmptyState` de pantalla | evidence: SandboxesPage, ConversationsPage, AlertsPage y PromptsPage renderizan EmptyState; `npm test` 1212/1212
- [x] Los huecos de paneles usan `EmptyState` compacto | evidence: diff de paneles (Métricas, Alertas, prompts, admin, paneles de traza) con variant="compact"; `npm test` 1212/1212
- [x] La ayuda extra aparece plegada | evidence: EmptyState abre con helpOpen=false; test «keeps the connect guide folded on any range until asked» pasa
- [x] `docs/ui-conventions.md` §12 describe el patrón | evidence: bullet «Un solo componente» en §12
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: typecheck sin errores, 136 ficheros / 1212 tests, build ✓

## Assumptions
- [x] La guía de conexión queda plegada siempre (hoy se abre sola a partir de 7 días) | confirmed: Marta 2026-12-23
- [x] Los textos de una línea dentro de formularios, desplegables y ventanas modales no son estados vacíos y no cambian | confirmed: Marta 2026-12-23
- [x] En Sandboxes, la leyenda, el código y «cómo se sabe el estado» van juntos en un único desplegable; en Prompts, las dos tarjetas de ejemplo quedan plegadas | confirmed: Marta 2026-12-23
- [x] La pantalla de Alertas sin reglas repite el botón «Nueva alerta» y su título pierde el punto final | confirmed: Marta 2026-12-23

## Next step
Marta valida en el navegador (no se pudo comprobar visualmente: extensión de Chrome sin conectar), `/confirm`, `/accept`, y fusión a main.

## History
