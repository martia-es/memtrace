---
id: T-20261224-usage-spike-alerts
status: done
phase: "Fase 1.95: Monitorización activa"
review: human
files:
  - api/src/domain/
  - api/src/application/
  - api/src/adapters/
  - api/tests/
  - migrations/postgres/
  - k8s/
  - deploy/helm/
  - dashboard/src/
  - dashboard/tests/
  - docs-site/
  - docs/adrs/
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: cfda63ae066a
sessions: 5dc0eddd-d6af-4d6d-8c88-91cb91075ea0
accepted_by: Marta
accepted_on: 2026-12-24
---
# Alertas de picos de uso (tokens, llamadas, peticiones y coste)

## Request
«Quiero hacer: Detectar picos de coste o tokens o llamadas excesivas», a raíz de la oleada de ciberataques en España.

## Clarifications
- Q: ¿Qué vigilar además del coste? | A: Tokens, Llamadas al modelo, Peticiones al agente, Llamadas por petición | by: Marta
- Q: ¿Cuándo es «pico»? | A: Ambos, a elegir (límite fijo o veces lo normal) | by: Marta
- Q: ¿Qué es «lo normal»? | A: Media de 7 días | by: Marta
- Q: ¿Cómo se activan? | A: Las crea cada uno | by: Marta

## Target shape
Maqueta `project/AlertasPicos.dc.html` en https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD

En «New alert», tipo nuevo **Usage**:

    Measure       Cost | Tokens | Model calls | Requests | Calls in a single request
    Compare with  A fixed limit | The usual for this agent
    Fire when     3 times the usual, over the last 1 hour
    And at least  10,000 tokens
    → «Usual right now: 12,400 tokens per hour. Fires above 37,200.»

## Decisions
- Métricas nuevas `tokens`, `model_calls`, `requests`, `max_calls_per_request`; `cost` pasa al tipo Usage.
- Modo «veces lo normal» en `params` (sin columnas nuevas); migración solo para ampliar las métricas permitidas.
- Lo normal = media por ventana de los 7 días anteriores a la ventana actual.
- Solo avisan (app y email), no cortan el agente.
- Se amplía el ADR-086; no se crea uno nuevo.
- Fuera: alertas por defecto, filtro de despliegue (tarea aparte), detección de tokens usados fuera del agente.

## Acceptance criteria
- [ ] Se puede crear una alerta de cada métrica con límite fijo y con «veces lo normal» | parcial: vitest de dominio y de pantalla en verde; no probado contra la app desplegada
- [ ] Una ráfaga de uso de un agente de ejemplo dispara la alerta, y el uso habitual no | parcial: cubierto en vitest con datos simulados; falta la prueba real
- [x] Sin historial suficiente la regla dice «Not enough data» y no avisa | evidence: tests/application/alert-metric-source-usage.test.ts (valor null con menos de 24 h)
- [ ] La pantalla coincide con la maqueta, en claro y oscuro | sin comprobar en navegador
- [x] Tests, typecheck y build de api y dashboard pasan; docs-site/platform/alerts.md actualizado | evidence: typecheck y build OK; vitest (ver History); tests/integration/usage.test.ts 2/2 contra ClickHouse 24.3 desechable; check-helm-parity y check-md-links OK

## Assumptions
- [x] «At least» es un mínimo absoluto obligatorio en el modo «veces lo normal» | confirmed: Marta 2026-12-24
- [x] «Historial suficiente» = al menos 24 horas de datos del agente | confirmed: Marta 2026-12-24
- [x] El tipo de regla se llama «Usage» y el coste pasa a él desde «Traffic» | confirmed: Marta 2026-12-24
- [x] En «Calls in a single request», lo normal es la media de llamadas por petición | confirmed: Marta 2026-12-24
- [x] Las ejecuciones de evaluación y red team cuentan como uso (igual que en Overview) | confirmed: Marta 2026-12-24
- [x] El valor mostrado en «veces» se mide contra mínimo/veces cuando lo normal es muy bajo | confirmed: Marta 2026-12-24
- [x] Lo normal se calcula sobre los spans de 7 días en cada pasada (sin agregados guardados) | confirmed: Marta 2026-12-24

## Next step
Marta despliega (`make db-migrate` o `make api dashboard`) y prueba; después `/confirm` y `/accept`.

## History
