---
id: T-20261223-business-view-redesign
status: in_progress
phase: Dashboard UX
review: human
files:
  - dashboard/src/ui/components/
  - dashboard/src/domain/
  - dashboard/src/application/trace-api.ts
  - dashboard/src/adapters/outbound/http-trace-api.ts
  - dashboard/src/ui/i18n/
  - dashboard/tests/
  - docs-site/platform/dashboard.md
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 974328369a7a
sessions: bda1eb9d-694a-4ea7-84d8-6a7015ce0804
---
# Rediseño de la vista de Negocio de una conversación

## Request
«Esta es la vista de negocio, no se está viendo bien». «Me gusta [la maqueta], y el "¿Fue una buena respuesta?" que llame a la API para evaluar. ¡Hazlo así!»

## Clarifications
- Q: ¿Qué es lo que no se ve bien? | A: Texto <tool_call> crudo, anchos descuadrados, demasiado técnico y «demasiado feo, tiene que ser mucho más atractivo» | by: Marta
- Q: ¿Te gusta la maqueta NegocioChat? | A: Me gusta; el «¿Fue una buena respuesta?» que llame a la API para evaluar | by: Marta
- Q: Al pulsar «No», ¿pedimos un motivo? | A: Comentario opcional | by: Marta
- Q: ¿Qué hacemos con cola, etiquetas, ID y métricas en la cabecera de Negocio? | A: Ocultar, salvo cola | by: Marta

## Target shape
Maqueta: artboard `NegocioChat` en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

- Cabecera en Negocio: título (primer mensaje), asistente · fecha · nº de preguntas, estado, selector de vista, «Anotar», «Añadir a una cola», cerrar.
- Columna centrada (~780 px): pregunta a la derecha, respuesta con avatar, sin bloques `<tool_call>`.
- Debajo de la respuesta, chips en lenguaje llano y «Ver cómo se hizo» (plegado; sin modelo, coste ni microsegundos).
- «¿Fue una buena respuesta?» Sí / No por respuesta; «No» abre un comentario opcional. Usa `POST /traces/{traceId}/feedback`.
- La vista Técnica no cambia.

## Decisions
- Sin cambios en la API: el endpoint de feedback (ADR-062) ya registra el voto de la sesión.
- Solo colores planos y componentes de `ui/components/`.

## Acceptance criteria
- [x] En Negocio no aparece ningún `<tool_call>` | evidence: test stripToolMarkup en `npm test` (1214 pasan)
- [ ] La conversación queda en una columna centrada como en la maqueta
- [ ] «Cómo se hizo» empieza plegado y no muestra modelo, coste ni tiempos
- [ ] Votar Sí/No guarda el voto y sigue marcado al reabrir; «No» admite comentario vacío | evidence: test de ThreadDrawer guarda el voto y el motivo; reabrir pendiente de prueba en navegador
- [ ] La cabecera de Negocio oculta ID, etiquetas, tokens y coste | evidence: test de ThreadDrawer (sin copiar ID, con cola); etiquetas y métricas pendiente de ver en navegador
- [ ] La vista Técnica se ve como antes
- [x] `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: typecheck limpio, 1214/1214 tests, build OK

## Assumptions
- [ ] La tarjeta de voto solo se muestra a quien tiene `annotation:write` (lo exige la API)
- [ ] En Negocio se quita la franja de «feedback del usuario final»; el voto propio se ve en la tarjeta
- [ ] Los `<tool_call>` se ocultan solo al mostrar; el dato guardado no se toca

## Next step
Marta prueba en http://localhost:5180 (vite del worktree) y valida; falta la comprobación visual (Chrome no estaba conectado).

## History
- 2026-12-23: definida.
