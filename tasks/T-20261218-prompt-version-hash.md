---
id: T-20261218-prompt-version-hash
status: done
phase: Prompts (UI)
review: human
files:
  - dashboard/src/domain/prompt-release.ts
  - dashboard/src/ui/components/PromptVersionList.vue
  - dashboard/src/ui/pages/PromptDetailPage.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/domain/prompt-release.test.ts
  - dashboard/tests/ui/prompts.test.ts
  - dashboard/tests/ui/prompts-redesign.test.ts
  - docs-site/platform/prompts.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 37a4bf855abc
sessions: 101bd156-28e0-4755-bad4-f34c078da700
accepted_by: Marta
accepted_on: 2026-12-18
---
# Mostrar el hash de cada versión de prompt en lugar de vN

## Request
"El v1, v2, ... no me vale, quiero el hash por favor" (cada versión de prompt debería identificarse con un hash, como un commit).

## Clarifications
- Q: ¿Qué es el hash de una versión? | A: Hash del contenido (el `contentHash` SHA-256 que ya existe; sin migración, igual texto = igual hash) | by: Marta
- Q: ¿Dónde sustituye el hash a vN? | A: Lista de versiones, cabecera de la versión y tarjetas de entorno (7 caracteres) | by: Marta
- Q: ¿Qué pasa con lo que ya usa vN (buscador, URLs, SDK, «behind», @1)? | A: Solo cambia lo que se ve; el número sigue por dentro (URLs, SDK, `@1`, «behind»); el buscador acepta hash o número; sin cambios en API ni SDK | by: Marta

## Target shape
Lista de versiones: `7f3a9c2 · dev pre test · hace 70 d` (antes `v3 · …`).
Cabecera: `7f3a9c2` + tags + «Saved … · from 4be1d09» (antes `v3` / `from v2`).
Tarjetas de entorno: `dev  7f3a9c2` (antes `dev  v3`).
Buscador: acepta un prefijo del hash, `v3`/`3` o parte del mensaje.
Un helper `shortHash(v)` en `dashboard/src/domain/prompt-release.ts` (7 primeros caracteres de `contentHash`); la API y el SDK no cambian (el DTO ya trae `contentHash`).

## Decisions
- Hash de contenido, 7 caracteres, sin migración (clarification 1).
- Solo se sustituye en lista, cabecera y tarjetas de entorno; dependencias, selectores, diff, playground y mensajes siguen con vN (clarifications 2 y 3).
- Dos versiones con el mismo texto comparten hash; el número sigue distinguiéndolas por dentro y en el `title` (tooltip) se muestra `vN` (assumption).

## Acceptance criteria
- [x] La lista, la cabecera y las tarjetas de entorno muestran el hash corto | evidence: tests/ui/prompts.test.ts (cabecera `h2`, tarjeta dev) y prompts-redesign.test.ts (tarjeta pro) pasan
- [x] El buscador encuentra por hash, por número y por mensaje | evidence: tests/domain/prompt-release.test.ts, `version hash`
- [x] `npm run typecheck`, `npm test` y `npm run build` en `dashboard/` pasan | evidence: typecheck sin errores, 126 ficheros / 1138 tests OK, build OK
- [x] docs-site menciona el hash de la versión | evidence: docs-site/platform/prompts.md; check-md-links OK

## Assumptions
- [x] Tooltip (`title`) con `vN` sobre el hash para no perder el orden | confirmed: Marta 2026-12-18
- [x] Los textos «from v2» de la cabecera pasan a «from <hash>» | confirmed: Marta 2026-12-18

## Next step
Marta valida en el dashboard (plan de pruebas en el mensaje); luego `/confirm`, `/accept` y fusión a main.

## History
