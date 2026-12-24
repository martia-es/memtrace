---
id: T-20261224-sdk-ts-lockfile
status: in_progress
phase: SDK (ADR-095)
files:
  - sdk/typescript/package-lock.json
sessions: 632938b3-4da8-4150-8c51-c461ba480c33
approved_by: Marta
approved_on: 2026-12-24
fingerprint: ff02d757c0ac
---
# Arreglar el package-lock del SDK TypeScript para poder publicar 0.5.0

## Request
La publicación `sdk-ts-v0.5.0` en npm falló en `npm ci`.

## Clarifications
- none: un solo fichero generado, sin cambio de comportamiento ni de contrato

## Target shape
`package-lock.json` regenerado desde cero con el `package.json` actual. Después se publica sin mover el tag:
`gh workflow run sdk-typescript-publish.yml --ref main`

## Decisions
- El lock perdió las dependencias opcionales por plataforma (`rolldown`, `lightningcss`) antes del 23 de diciembre; el CI de TypeScript falla desde entonces.

## Acceptance criteria
- [ ] El CI «TypeScript SDK CI» pasa en la rama o en main
- [ ] Pruebas y build en verde con el lock nuevo

## Assumptions
- [ ] Regenerar desde cero puede subir versiones de dependencias de desarrollo dentro de los rangos ya declarados

## Next step
Esperando aprobación de Marta.

## History
- 2026-12-24: definida.
