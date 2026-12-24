---
id: T-20261224-sdk-ts-lockfile
status: done
phase: SDK (ADR-095)
files:
  - sdk/typescript/package-lock.json
sessions: 632938b3-4da8-4150-8c51-c461ba480c33
approved_by: Marta
approved_on: 2026-12-24
fingerprint: ff02d757c0ac
accepted_by: Marta
accepted_on: 2026-12-24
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
- [x] El CI «TypeScript SDK CI» pasa en la rama o en main | evidence: los mismos pasos (npm ci, typecheck, test, build) en contenedores Linux node:20 y node:24: 155 passed, 1 skipped, build ok. El workflow de GitHub solo corre en main o en PR; se comprobará tras fusionar
- [x] Pruebas y build en verde con el lock nuevo | evidence: macOS y Linux, 155 passed 1 skipped y build ok

## Assumptions
- [x] Regenerar desde cero puede subir versiones de dependencias de desarrollo dentro de los rangos ya declarados | confirmed: Marta 2026-12-24

## Next step
Marta valida; fusionar a main, comprobar el CI y lanzar `gh workflow run sdk-typescript-publish.yml --ref main`.

## History
- 2026-12-24: definida.
