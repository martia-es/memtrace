---
id: T-20261224-audit-export
status: done
phase: "Fase 1.9: Protección de datos"
review: human
files:
  - api/src/domain/audit.ts
  - api/src/domain/audit-export.ts
  - api/src/application/audit-service.ts
  - api/src/application/export-service.ts
  - api/src/application/export-manifest.ts
  - api/src/application/ports/audit-repository.ts
  - api/src/adapters/outbound/postgres/postgres-audit-repository.ts
  - api/src/adapters/inbound/http/
  - api/src/app/api/
  - api/src/dependency-container.ts
  - api/tests/
  - dashboard/src/application/identity-api.ts
  - dashboard/src/adapters/outbound/http-identity-api.ts
  - dashboard/src/ui/components/admin/AuditLogPanel.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs-site/platform/data-protection.md
  - docs-site/platform/api.md
  - docs/adrs/storage/adr-084-data-protection-retention-masking-audit-and-export.md
  - docs/roadmap.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: a401ef211fd4
sessions: d4bb6900-d825-41b0-ad2c-9473919940f3
accepted_by: Marta
accepted_on: 2026-12-24
---
# Registro de auditoría completo y exportable (épico 3, tanda 1)

## Request
"Profundicemos en el epico 3" y, ante la propuesta de tapar huecos + descarga (C1) + comprobante (C2), "Hazlo".
El envío nocturno a S3 (C3) y la guía SIEM (C4) quedan para la tanda 2.

## Clarifications
- Q: ¿Te encaja el orden (primero huecos + C1 + C2, después C3 + C4)? | A: "Hazlo" | by: Marta
- Q: ¿Qué acciones que hoy no se apuntan añadimos? | A: "Seguridad y gobierno" (accesos SSO/SCIM/tokens/despliegues, conexiones aprobadas o bloqueadas, reglas de aprobación, despliegues, publicar/mover prompts y todos los borrados) | by: Marta
- Q: ¿Cómo descarga el equipo de seguridad el registro? | A: "Pantalla y API" (bloque Descargar con fechas, máx. 31 días, en Audit log) | by: Marta
- Q: ¿Cómo se entrega el comprobante? | A: "Segundo fichero" (se pide después con el identificador de la exportación; vale para auditoría y datos) | by: Marta

## Target shape
```
GET /organizations/{org}/audit/export?from=&to=          (audit:read, máx. 31 días; dryRun=1 cuenta)
  → audit-2026-12-01_2026-12-08.jsonl   (una entrada por línea, de antigua a nueva)
  → cabecera X-Export-Id: 9f1c…
GET /organizations/{org}/audit/export/{exportId}/manifest            (audit:read)
GET /experiments/{id}/export/{exportId}/manifest                     (data:export)
  → { exportId, kind, from, to, records, sha256, exportedBy, exportedAt, completedAt }
```
Pantalla Audit log: tarjeta «Descargar el registro» (Desde, Hasta, Preparar, Descargar), igual que Export data.
En la lista, cada «Exportación completada» tiene un enlace «Comprobante».

Acciones nuevas en el registro:
- Accesos: ajustes SSO, mapeos de grupos, tokens SCIM, altas/cambios/bajas por SCIM, tokens personales, acceso a despliegues.
- Gobierno: conexiones (declarar, aprobar, bloquear, quitar), ficha del agente, reglas de aprobación y decisiones,
  despliegues (crear, cambiar, borrar, desplegar), publicar versión de prompt, mover/quitar tag, política del prompt,
  objetivos de evaluador.
- Borrados: datasets, items, carpetas, informes, métricas custom, anotaciones, feedback, versiones de prompt.
- Exportaciones: inicio (auditoría) y «completada» con nº de registros y SHA-256.

## Decisions
- El comprobante se guarda como una entrada `export.completed` en el propio `audit_log`: sin tabla ni migración nueva.
- Una exportación cortada a medias no tiene comprobante.
- La exportación se apunta antes del primer byte; si no se puede, no se exporta (igual que hoy con los datos).
- Las acciones nuevas se apuntan sin romper la petición si falla el registro (patrón actual de cambios).
- ADR-084 se amplía; no hay ADR nuevo.

## Acceptance criteria
- [x] Cada acción de la lista deja una entrada con actor, acción y objetivo, sin contenido ni secretos; hay tests | evidence: tests/http/audit-actions.test.ts (toda acción tiene quien la apunte; token, conexión y SCIM de cabo a rabo); no hay un test por cada ruta
- [x] La descarga por API devuelve JSONL solo de esa organización, sin `audit:read` da 403 y más de 31 días da 400 | evidence: audit-export.test.ts, data-protection-routes.test.ts, integración en Postgres desechable (10/10) y curl contra la API local (200, 401 sin sesión, 400)
- [x] El SHA-256 y el nº de registros del comprobante coinciden con el fichero descargado (auditoría y datos); alterar el fichero se detecta | evidence: curl + shasum contra la API local coinciden (auditoría); export-service.test.ts (datos y fichero alterado)
- [x] La pantalla permite descargar y abrir el comprobante, con componentes existentes y textos en es/en | evidence: Chrome sin ventana contra API local (captura: tarjeta, «Entradas listas: 3», enlace «Comprobante»); data-protection.test.ts
- [x] `typecheck` y tests de api y dashboard en verde; docs-site, ADR-084 y roadmap actualizados | evidence: typecheck limpio; dashboard 1222/1222 y build; api 1545 pasan y 1 falla por tiempo agotado con la máquina cargada (demo-login, pasa aislado); check-md-links OK

## Assumptions
- [x] La acción de retirar un voto se llama `user_feedback.delete` (`feedback.delete` chocaba con las claves de traducción) | confirmed: Marta 2026-12-24
- [x] Si el voto lo retira un agente con API key, el actor es «api-key» | confirmed: Marta 2026-12-24
- [x] Los inicios de sesión y las lecturas de listas/métricas siguen sin apuntarse | confirmed: Marta 2026-12-24
- [x] Los cambios que no son de seguridad (crear o editar datasets, informes, tema, avatar, colas) no se apuntan | confirmed: Marta 2026-12-24
- [x] Un token personal se apunta en cada organización de la persona | confirmed: Marta 2026-12-24
- [x] Lo que hace SCIM aparece con actor «scim» | confirmed: Marta 2026-12-24
- [x] La tarjeta nueva copia la de Export data y no necesita propuesta previa en el canvas | confirmed: Marta 2026-12-24
- [x] El comprobante sirve para detectar cortes o cambios en el camino; no es una firma criptográfica | confirmed: Marta 2026-12-24

## Next step
Marta prueba la rama `feat/audit-export` y da `/confirm` y `/accept`; después, fusión a main y `make api dashboard`.

## History
