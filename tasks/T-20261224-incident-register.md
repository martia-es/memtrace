---
id: T-20261224-incident-register
status: done
phase: "Fase 1.95: Monitorización activa"
review: human
files:
  - tasks/T-20261224-incident-register.md
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - migrations/postgres/
  - deploy/helm/memtrace/
  - k8s/
  - docs/
  - docs-site/
  - kustomization.yaml
approved_by: Marta
approved_on: 2026-12-24
fingerprint: af2487fe33bf
sessions: 768312d9-c3e6-456e-b369-0b0afd72a306
accepted_by: Marta
accepted_on: 2026-12-24
---
# Registro de incidentes graves (AI Act, arts. 72-73)

## Request
«Sobre el AI Act de la Unión Europea, ¿qué más podemos contemplar aquí?» → «sii» a preparar la propuesta del registro de incidentes graves. Primero propuesta de UI.

## Clarifications
- Q: ¿Cómo nace un incidente? | A: «Desde alerta y a mano» | by: Marta
- Q: ¿Para qué agentes se puede abrir? | A: «Todos» | by: Marta
- Q: ¿Qué hace MemTrace con el plazo de notificación? | A: «Cuenta atrás y aviso» | by: Marta
- Q: ¿Dónde va la pantalla? | A: «Overview › Incidents» | by: Marta

- Q: ¿Quién puede abrir y gestionar un incidente? | A: «Técnico y gobernanza» | by: Marta
- Q: ¿A quién se avisa por email? | A: «Responsable y lista» | by: Marta
- Q: ¿Formato del informe? | A: «Documento imprimible» | by: Marta
- Q: ¿Qué entra en la primera versión? | A: «También MCP de lectura» | by: Marta
- Q: ¿Vale la maqueta publicada? | A: «dale» | by: Marta

## Target shape
Maqueta validada: artefacto de propuestas, `IncidentesRegistro.dc.html`.

- Overview › Incidents: tarjetas (abiertos, próximo plazo, notificados este año), tabla (incidente, gravedad, estado, días) y ficha lateral (agente, responsable, gravedad, estado, descripción, evidencias, historial, «Export report», «Mark as notified»).
- «Open incident» en una alerta disparada y «New incident» a mano.
- API REST bajo `/api/v1` para listar, ver, crear y editar; dos herramientas MCP de lectura: `list_incidents`, `get_incident`.
- Emails al responsable y a la lista extra: al asignar, a mitad de plazo y el día antes.
- Vista imprimible del informe (PDF desde el navegador). Nada se envía a la autoridad.

## Decisions
- Plazos del art. 73 desde que se tiene conocimiento: 15 días (grave), 10 (fallecimiento), 2 (generalizado o infraestructura crítica). Sin valorar: cuenta 15.
- El plazo legal se destaca solo en riesgo alto; en el resto es orientativo.
- Permisos: nuevo `incident:manage` para `technical`, `governance` y `org_admin`; leer requiere poder leer el agente.
- Cada cambio queda en la auditoría y en el historial del incidente. Los incidentes no se borran: se descartan como «no grave».
- Tablas en Postgres detrás de puertos (`domain/`, `application/`, `adapters/`), migración siguiente libre y copia en Helm.
- ADR nuevo en `docs/adrs/governance/` (modelo de datos y contrato público); roadmap, `docs/ui-conventions.md` y `docs-site/platform/`.
- Fuera: SDK, envío a la autoridad, incidentes automáticos, webhooks.

## Acceptance criteria
- [x] Desde una alerta disparada se abre un incidente enlazado a ella; también se crea a mano | evidence: `dashboard/tests/ui/incidents-page.test.ts` (alta desde `?new=1&alert=r1`); falta verlo en el navegador (plan de pruebas)
- [x] La lista y la ficha muestran días restantes correctos para 15, 10 y 2 días | evidence: `api/tests/domain/incident.test.ts` e `incidents-page.test.ts` («6 days»)
- [x] Sin `incident:manage` la API rechaza crear o editar, y no se ven incidentes de agentes ajenos | evidence: `api/tests/application/incident-service.test.ts` (403 y 404)
- [x] Los avisos por email salen una sola vez cada uno y paran al notificar o cerrar | evidence: `incident.test.ts` e `incident-service.test.ts` (dos pasadas, un correo)
- [x] El informe se ve e imprime con todos los datos e historial | evidence: `dashboard/tests/ui/incident-report.test.ts` (campos, historial y `window.print`); falta verlo impreso en el navegador
- [x] `list_incidents` y `get_incident` responden por MCP respetando permisos | evidence: `api/tests/http/mcp-incidents.test.ts` (ruta MCP real, servicio real, repositorio en memoria)
- [x] typecheck y tests de api y dashboard, paridad Helm y enlaces de docs pasan | evidence: tras fusionar main, API 1568 y dashboard 1229 en verde; `check-helm-parity.py` OK (en una copia con secretos de ejemplo); 317 `.md` sin enlaces rotos; migraciones y repositorio probados en un Postgres desechable

## Assumptions
- [x] Estados: abierto, investigando, notificado, cerrado (y descartado como no grave) | confirmed: Marta 2026-12-24
- [x] La lista extra de emails es por organización, hasta 10 direcciones | confirmed: Marta 2026-12-24
- [x] Los avisos se revisan con el mismo CronJob de las alertas | confirmed: Marta 2026-12-24
- [x] La interfaz va en inglés y español, como el resto | confirmed: Marta 2026-12-24
- [x] La lista de incidentes es de toda la organización (todos los agentes visibles), como la maqueta; la página vive como pestaña de Alerts | confirmed: Marta 2026-12-24
- [x] Un aviso se marca como hecho aunque no haya proveedor de correo, y los avisos no cuentan en el tope diario de emails | confirmed: Marta 2026-12-24
- [x] Un usuario de una consultora partner con rol `technical` también puede gestionar incidentes | confirmed: Marta 2026-12-24
- [x] Borrar un agente borra sus incidentes, como el resto de sus datos | confirmed: Marta 2026-12-24

## Next step
Marta valida con el plan de pruebas, `/confirm` y `/accept`; después, fusión a main.

## History
- 2026-12-24: definición creada.
