---
id: T-20261230-dashboard-deps
status: done
phase: Operación en producción (F8, ADR-096)
review: human
files:
  - dashboard/package.json
  - dashboard/package-lock.json
approved_by: Marta
approved_on: 2026-12-30
fingerprint: b6cee7c220d6
sessions: 4f8ea7ac-3f64-4f43-a4f2-19dca18bbabc
accepted_by: Marta
accepted_on: 2026-12-30
---
# Dashboard: cerrar las alertas de Dependabot de minimatch y glob

## Request
"arreglalo" (la vulnerabilidad de Dependabot #379; al ver que había otra, #380, se pidió arreglar las dos)

## Clarifications
- Q: ¿Qué alertas se arreglan, #379 (minimatch) y/o #380 (glob)? | A: Las dos | by: Marta

## Target shape
    "overrides": { "glob": "^15.0.5", "minimatch": "^11.0.25" }   # dashboard/package.json
    package-lock.json regenerado para esos dos paquetes

## Decisions
- Son dependencias transitivas de desarrollo (`@vue/test-utils` → `js-beautify`); se suben con los `overrides` que ya existen.

## Acceptance criteria
- [x] `npm ls glob minimatch` muestra glob >= 15.0.5 y minimatch >= 11.0.25 | evidence: glob@15.0.20, minimatch@11.0.31
- [x] `npm ci`, `npm run typecheck`, `npm test` y `npm run build` pasan en `dashboard/` | evidence: 0 vulnerabilidades, typecheck 0, 1269 tests OK, build 0
- [x] Las alertas #379 y #380 quedan cerradas en GitHub tras fusionar | evidence: tras fusionar (b82d456b), `gh api .../dependabot/alerts/379` y `/380` → `fixed`

## Assumptions
- none

## Next step
Con el ok de Marta, fusionar a main; comprobar en GitHub que #379 y #380 se cierran, marcar ese criterio, pasar a `verification` y pedir `/accept`.

## History
