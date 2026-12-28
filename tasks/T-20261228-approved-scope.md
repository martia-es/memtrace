---
id: T-20261228-approved-scope
status: in_progress
phase: Trace (gobierno de agentes)
review: human
files:
  - api/src/
  - api/tests/
  - migrations/postgres/071_approved_scopes.sql
  - kustomization.yaml
  - deploy/helm/
  - docs/adrs/
  - docs/backlog.md
  - docs-site/
approved_by: Marta
approved_on: 2026-12-28
fingerprint: 1c42cc5e1f30
sessions: 938ad754-d662-4ac2-b620-a14c41213aff
---
# Declarado contra desplegado (entrega 1: motor y API)

## Request
"Como responsable de una plataforma de agentes en un entorno regulado, quiero comparar automáticamente lo que se
aprobó para un agente con lo que realmente corrió en producción." Al aprobar se guarda el alcance (prompt, modelo,
tools y conexiones, condiciones de evaluación) con un hash; se compara con las trazas (coincide / difiere / no
observable); si difiere, hallazgo con la aprobación adjunta y aviso; el hash se recalcula en cadencia de auditoría
("mutation-after-landing"). Fuera: bloquear despliegues, juzgar calidad, estado vivo.

## Clarifications
- Q: ¿De dónde sale la ficha de lo aprobado? | A: Un botón en MemTrace | by: Marta
- Q: ¿Dónde vive el hallazgo y cómo se avisa? | A: Además, incidente (lista, campana, email e incidente) | by: Marta
- Q: ¿Cuánto entra en la primera entrega? | A: Todo lo de la historia (en 2 entregas: motor y API, después pantalla) | by: Marta
- Q: ¿Qué se hace con las condiciones de evaluación? | A: Guardar como evidencia | by: Marta
- Q: ¿Quién puede firmar la ficha? | A: Gobierno (governance:manage) | by: Marta
- Q: ¿Cada cuánto se compara? | A: Cada 10 min + botón; hash una vez al día | by: Marta
- Q: ¿Qué entornos se vigilan? | A: Cualquiera con ficha | by: Marta
- Q: ¿Cómo se crea el incidente? | A: A mano, con botón | by: Marta

## Target shape
```
GET  /api/v1/experiments/{id}/approved-scopes/draft?environment=pro   ficha prerrellenada con lo actual
POST /api/v1/experiments/{id}/approved-scopes                          firmar (governance:manage)
GET  /api/v1/experiments/{id}/approved-scopes                          historial con estado valid | mutated
GET  /api/v1/experiments/{id}/scope-check?environment=pro              coincide | difiere | no observable
POST /api/v1/experiments/{id}/scope-check                              comprobar ahora
GET  /api/v1/experiments/{id}/scope-findings                           hallazgos

Hallazgo: "pro · prompt support-answer: aprobado v12, visto v13 · primera traza 5 dic 10:42 ·
           firmó Ana el 1 dic · hash 9f3a… · evidencia: traza abc123"
```
La campana y un email avisan. El worker actual compara cada 10 min y revisa hashes una vez al día.
La pantalla y el botón "Abrir incidente" son la entrega 2 (tarea aparte, con propuesta en el canvas antes).

## Decisions
- Ficha inmutable por agente y entorno; firmar otra sustituye a la anterior, que queda en el historial.
- Se guarda el texto canónico exacto y su SHA-256.
- ADR nuevo en governance (modelo de datos y contrato público).

## Acceptance criteria
- [x] Aprobado prompt v12 y modelo X, trazas con v13: hallazgo con ambas versiones y hora de la primera traza distinta | evidence: tests/domain/approved-scope.test.ts y tests/integration/approved-scope.test.ts (Postgres y ClickHouse desechables), en verde
- [x] Aprobadas tres tools, una traza llama a una cuarta: hallazgo de conexión no declarada | evidence: tests/domain/approved-scope.test.ts "reports a fourth tool"
- [x] Ficha modificada o referencia que ya no existe: queda `mutated`, no válida | evidence: integración "marks a modified approval as mutated" (contenido modificado). La referencia rota no tiene test propio
- [x] Trazas sin nombrar tool, servidor MCP, prompt o modelo: `not_observable`, nunca `match` | evidence: tests de dominio "not observable"
- [x] Volver a una versión de prompt aprobada antes no genera hallazgo | evidence: tests de dominio "rollback"
- [x] Cada hallazgo incluye quién aprobó, cuándo, evidencia y lo observado | evidence: integración, approvedBy y scopeHash en el hallazgo
- [ ] Hallazgo nuevo: aparece en la campana y se envía email una sola vez
- [x] docs-site en inglés y español | evidence: docs-site/platform/assistants.md y docs-site/es/platform/assistants.md

## Assumptions
- [ ] El entorno de una traza es `deployment.environment.name`; sin él no cuenta para ningún entorno (`not_observable`)
- [ ] "Volver atrás" solo vale para versión de prompt y modelo de fichas anteriores no mutadas; tools y conexiones se comparan solo con la ficha vigente
- [ ] El email va a los destinatarios de avisos de conexiones del agente; la campana, a quien puede ver la ficha
- [ ] Un hallazgo por ficha, tipo y valor visto; no se borran
- [ ] Sin permisos nuevos: leer con governance:read o assistant:manage
- [ ] La migración 071 se fusiona después de la 070 (T-20261226-test-rule)
- [ ] Una tool o modelo aprobados que no se han visto quedan `not_observable`
- [ ] Un prompt que no está en el registro se puede firmar por nombre y versión
- [ ] La ficha prerrellenada mira los últimos 7 días; cada comparación, las últimas 24 h desde la firma
- [ ] La referencia a la evaluación es un run del propio agente

## Next step
Campana: el email está probado en integración; la campana tiene endpoint, verla en pantalla es la entrega 2.
Desplegado en el clúster local (API + migración 071, junto con feat/test-rule); paridad Helm OK. Falta firmar una ficha
por HTTP y ver el hallazgo (lo hace Marta), `/confirm`, `/accept` y fusionar. Después, entrega 2 (pantalla). Sin probar: endpoints por HTTP (el hook bloqueó el comando) y paridad Helm (faltan los secretos en el worktree). Después, entrega 2 (pantalla).

## History
- 2026-12-28 definición
