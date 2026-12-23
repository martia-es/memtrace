---
id: T-20261223-connection-drift-alert
status: done
phase: Fase 1.75 · Registro de asistentes (ADR-053)
depends_on: T-20261223-connection-drift-capture
review: human
files:
  - migrations/postgres/
  - deploy/helm/memtrace/
  - k8s/
  - api/src/
  - api/tests/
  - api/.env.example
  - dashboard/src/
  - dashboard/tests/
  - examples/weather_assistant/
  - docs/adrs/governance/adr-053-assistant-registry-data-model.md
  - docs/roadmap.md
  - docs/backlog.md
  - docs-site/platform/
  - kustomization.yaml
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 60ac4ecf1082
sessions: d4bb6900-d825-41b0-ad2c-9473919940f3
accepted_by: Marta
accepted_on: 2026-12-23
---
# Drift de conexiones, tanda 2: alerta y demo

## Request
«haz la tanda 2» (A4 alerta de drift y A5 demo del épico 1).

## Clarifications
- Q: ¿Cómo quieres enterarte de una conexión sin aprobar? | A: Siempre en la app, email opcional (Recomendado) | by: Marta
- Q: ¿La alerta avisa de las conexiones ya pendientes? | A: Sí, también (Recomendado) | by: Marta
- Q: ¿Qué usamos para la demo? | A: Weather assistant (Recomendado) | by: Marta
- Q: ¿Te encaja el tablero 163 del canvas (aviso en la campana, franja y enlace a la traza en la ficha, destinatarios de correo)? | A: Sí, así | by: Marta
- Q: ¿Avisamos también de las tools locales nuevas? | A: Sí, también tools | by: Marta
- Q: ¿Quién puede añadir los destinatarios del correo de drift? | A: Quien gestiona el agente (Recomendado) | by: Marta

## Target shape
Tablero 163: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD#artboard-DriftAlerta
```
Campana › Firing now    un aviso por conexión pendiente (MCP, agente y tool): revisar · abrir traza
Ficha del agente        franja de drift · «Open evidence trace» en la tarjeta · «Add recipients»
Aprobar o bloquear      el aviso desaparece
Correo (opcional)       lo envía el job que sincroniza cada 10 min, una sola vez por conexión
Demo                    weather_assistant: MCP air-quality + sub-agente packing-advisor -> drift -> aprobar -> aviso cerrado
```

## Decisions
- El aviso se calcula del estado de la conexión (`pending`), no es una regla de alerta: se cierra solo al aprobar o bloquear.
- Migración 064: traza de evidencia y fecha de envío en `assistant_connections`, y destinatarios por agente.
- Lo ve quien tiene `experiment:read`, como el resto de la campana; editar destinatarios pide `assistant:manage` y queda en auditoría.
- Solo detección: ni la interfaz ni la documentación dicen que se bloquee.
- Se amplía el ADR-053.

## Acceptance criteria
- [x] Cada conexión pendiente (MCP, agente, tool) sale una vez en la campana y desaparece al aprobar o bloquear | evidence: integración en Postgres desechable (`assistant-registry`: al aprobar, la lista queda vacía) y test de la campana en `alerts-page.test.ts`; sin ver en navegador
- [x] La tarjeta enlaza a una traza real donde se ve la llamada | evidence: tests de `observedFrom` (traza del último span), integración y UI (`evidence-c9`); sin ver con trazas reales en navegador
- [x] Con destinatarios, llega un correo por conexión nueva o pendiente, sin repetirse | evidence: `drift-notifier.test.ts` e integración (`listDriftToEmail` vacío tras marcar); sin envío real con Resend
- [x] Sin destinatarios o sin proveedor de correo, no falla nada | evidence: `drift-notifier.test.ts` e integración
- [x] Un test demuestra que no se ven avisos de agentes de otro experimento | evidence: integración `lists pending connections only for the experiments asked for` (54 pasan)
- [x] Siguiendo el README, el weather assistant genera drift de un MCP y de un agente, y al aprobar se cierra | evidence: pila local desechable (ingesta, colector, ClickHouse, Postgres, API, dashboard) y navegador sin ventana: 4 avisos, traza de evidencia abierta, aprobar MCP y agente los quita de la campana, agente enlazado al catálogo. Modelo SIMULADO (las claves de Google del `.env` dan 401), sin Kafka y sin probar en el clúster
- [x] Paridad Helm/Kustomize comprobada | evidence: `check-helm-parity.py` sobre copia con secretos de ejemplo: OK (96 objetos / 94)

## Assumptions
- [x] Varias conexiones nuevas del mismo agente en la misma pasada van en un solo correo | confirmed: Marta 2026-12-23
- [x] El correo respeta el tope diario de correos de alertas de la organización | confirmed: Marta 2026-12-23
- [x] El sub-agente de la demo se llama `packing-advisor` | confirmed: Marta 2026-12-23
- [x] La traza de evidencia es la más reciente vista; si ya se borró por retención, el enlace no encuentra la traza | confirmed: Marta 2026-12-23
- [x] Una tool servida por un MCP también avisa, además de su servidor | confirmed: Marta 2026-12-23
- [x] Las llamadas del aviso son las de la ventana de observación (30 días) y se actualizan en cada sincronización | confirmed: Marta 2026-12-23
- [x] Sin proveedor de correo o con el tope agotado no se marca como enviado: se reintenta después | confirmed: Marta 2026-12-23
- [x] Un agente retirado no avisa | confirmed: Marta 2026-12-23
- [x] La franja de la ficha pasa a decir «Drift: N connections in use were never approved» | confirmed: Marta 2026-12-23
- [x] El sub-agente solo se añade al asistente en ejecución, no a las evaluaciones | confirmed: Marta 2026-12-23
- [x] No se incluyen las capturas/GIF para el README que pedía el documento original | confirmed: Marta 2026-12-23

## Next step
Rama `feat/connection-drift-alert` subida (API 1537, dashboard 1221, ejemplo 133, integración 54). Falta que Marta recorra la demo en su clúster.

## History
- 2026-12-23: definida.
- 2026-12-23: aprobada y construida; Marta pide terminar lo pendiente y se añade `kustomization.yaml` a `files`.
