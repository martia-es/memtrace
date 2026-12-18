---
id: T-20261218-approval-rules-people
status: done
phase: Prompts (aprobaciones por entorno)
depends_on: T-20261218-approval-rules-clarity
review: human
files:
  - api/src/application/approval-service.ts
  - api/src/adapters/inbound/http/contract.ts
  - api/tests/
  - dashboard/src/ui/components/ApprovalFlowChart.vue
  - dashboard/src/ui/components/PromptApprovals.vue
  - dashboard/src/domain/approvals.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs-site/platform/prompts.md
  - docs-site/platform/api.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 321cd6dda371
sessions: 795457a5-974f-4f63-8f20-04b43a3119fa
accepted_by: Marta
accepted_on: 2026-12-18
---
# Foto de cada persona y «qué falta» en las reglas de aprobación

## Request
«Quiero que digas las reglas, que en cada persona pongas su foto de perfil y que además digas what's missing» (panel Release rules, tras T-20261218-approval-rules-clarity, ya fusionada en main). El historial no se toca.

## Clarifications
- Q: ¿Dónde mostramos «lo que falta»? | A: En la tarjeta del paso pendiente (Recomendada): si hay una solicitud pendiente, esa tarjeta marca cada requisito (aprobado / falta); las demás tarjetas quedan como reglas | by: Marta
- Q: ¿Añadimos la imagen a la respuesta de la API de aprobaciones? | A: Sí, campo opcional (Recomendada): `image` por aprobador; solo las personas concretas llevan foto, los perfiles no | by: Marta
- Q: ¿El historial entra? | A: No, el historial queda como está | by: Marta

## Target shape
API: `GET /prompts/:id/approvals` → `approvers[]` pasa de `{ userId, name, roles }` a `{ userId, name, roles, email, image? }` (campos nuevos, opcionales; no rompe a nadie).

Tarjeta del paso `pre` con una solicitud pendiente «Move pre to v3»:
```
PRE
2 approvals · falta 1
Move pre
  ⏳ 1 × anyone with the Business profile      falta 1
  ✓  (foto) Marta Fernández García  Required   aprobó
```
Sin solicitud pendiente, las tarjetas muestran solo la regla; cada persona obligatoria lleva su foto (iniciales si no tiene o no carga, con `PersonAvatar`). Los perfiles llevan la letra del perfil, sin foto.

## Decisions
- Foto con `PersonAvatar` (ya existe) en el lugar de las iniciales actuales de las personas obligatorias.
- «Lo que falta» sale de `request.evaluation` (roles need/have, missingApprovers) de la solicitud pendiente de ese paso; si hay varias, la más reciente.
- Solo cambia el contrato de forma aditiva (campos opcionales).

## Acceptance criteria
- [x] La API devuelve `email` e `image` de cada aprobador; test de API | evidence: test approver directory, 37/37 api
- [x] Cada persona obligatoria muestra su foto (o iniciales) | evidence: test del dashboard: img con la foto de Ana
- [x] El paso con solicitud pendiente muestra qué requisitos están cumplidos y cuáles faltan | evidence: test: «1 missing», 1 Approved y 1 Missing
- [x] Textos en en.ts y es.ts; docs-site actualizado | evidence: claves en en/es y docs-site/platform/prompts.md
- [x] typecheck, tests y build de api/ y dashboard/ pasan | evidence: api typecheck+37 tests; dashboard typecheck, 1144 tests, build

## Assumptions
- [x] Si hay varias solicitudes pendientes en el mismo paso, se muestra la más reciente | confirmed: Marta 2026-12-18
- [x] Una persona obligatoria que aún no aprobó aparece como «falta»; la que aprobó, con ✓ | confirmed: Marta 2026-12-18

## Next step
Aprobar con `/approve T-20261218-approval-rules-people`.

## History
