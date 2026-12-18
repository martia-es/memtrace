---
id: T-20261218-approval-rules-clarity
status: done
phase: Prompts (aprobaciones por entorno)
review: human
files:
  - dashboard/src/ui/components/ApprovalFlowChart.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/ui/prompt-approvals.test.ts
approved_by: Marta
approved_on: 2026-12-18
fingerprint: d9dd62365d2e
sessions: 795457a5-974f-4f63-8f20-04b43a3119fa
accepted_by: Marta
accepted_on: 2026-12-18
---
# Reglas de aprobación más claras en «Release rules»

## Request
«me gustaría mejorar esto para que se entiendan mejor las reglas, creo que eso no es muy entendible» (panel Release rules, bloque «Who has to approve»).

## Clarifications
- Q: ¿Cómo mostramos cada paso? | A: Frase clara: «Necesita N aprobaciones: 1 persona con perfil Business (cualquiera) y Marta Fernández (obligatoria)» | by: Marta
- Q: ¿Qué hacemos con el número grande «2 approvals»? | A: Total real, con el desglose explicado debajo | by: Marta
- Q: ¿Incluimos el historial? | A: Solo las reglas | by: Marta

## Target shape
Cada tarjeta de `ApprovalFlowChart.vue` (Publish, dev, pre, pro):
```
PRE
2 aprobaciones            <- suma real (perfiles + personas obligatorias)
Move pre
  Cualquiera con perfil Business   x1
  Marta Fernández  (obligatoria)
```
Sin nombres cortados (la fila puede ocupar dos líneas), etiquetas «cualquiera con perfil X» / «obligatoria» / «de la organización» en lugar de «any person» / «always». Sin aprobación: «Sin aprobación: lo hace quien tenga permiso». Los textos pasan por i18n (en + es).

## Decisions
- Solo se toca el componente que dibuja y sus textos; no cambia la lógica de reglas ni la API.
- El total suma el mínimo de cada perfil + cada persona obligatoria (respuesta 2).
- El historial queda fuera (respuesta 3).

## Acceptance criteria
- [x] Cada tarjeta muestra el total real y el desglose con texto completo | evidence: test de tarjetas actualizado, 3 aprobaciones = 1+1+1
- [x] Los textos están en en.ts y es.ts | evidence: claves approvalFlowChart.* añadidas en ambos
- [x] `npm run typecheck`, `npm test` y `npm run build` en dashboard/ pasan | evidence: typecheck ok, 1143/1143 tests, build ok

## Assumptions
- [x] El total suma `min` de cada perfil + personas obligatorias (la regla real puede ser «N de estos», no se cambia) | confirmed: Marta 2026-12-18
- [x] Se actualizó el test existente prompt-approvals.test.ts (esperaba las etiquetas antiguas) y se añadió a `files` | confirmed: Marta 2026-12-18
- [x] Se mantiene el aspecto de tarjetas y el flujo con flechas, sin colores nuevos | confirmed: Marta 2026-12-18

## Next step
Aprobar con `/approve T-20261218-approval-rules-clarity`.

## History
