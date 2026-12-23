---
id: T-20261223-vite-update
status: done
phase: Maintenance
files:
  - api/package.json
  - api/package-lock.json
  - dashboard/package.json
  - dashboard/package-lock.json
approved_by: Marta
approved_on: 2026-12-23
fingerprint: e45011ea5480
sessions: 56d5ad41-0d9d-4680-83a4-a6f6a3c5b8f5
accepted_by: Marta
accepted_on: 2026-12-23
---
# Actualizar Vite por la alerta de seguridad

## Request
"Sii revisalas" (alertas de Dependabot) y "Si" a actualizar `vite`.

## Clarifications
- Q: ¿Actualizo vite ahora? | A: Si | by: Marta

## Target shape
```
api/package-lock.json        vite 8.3.4 -> 8.3.7 (o superior dentro de 8.x)
dashboard/package-lock.json  vite 8.3.4 -> 8.3.7 (o superior dentro de 8.x)
dashboard/package.json       "vite": "^8.3.7"
```

## Decisions
- Solo `vite`. `orjson` no tiene parche publicado (llega por `langsmith`): se queda como está.

## Acceptance criteria
- [x] Los dos lockfiles resuelven `vite` 8.3.7 o superior | evidence: ambos en 8.4.5
- [x] Pasan typecheck y tests de `api` y `dashboard`, y build del dashboard | evidence: api 1508, dashboard 1210, build OK y las dos imágenes Docker construyen

## Assumptions
- none

## Next step
Marta valida; después fusionar `chore/vite-security-update` en main.

## History
- 2026-12-23 creada en `.worktrees/vite-update`, rama `chore/vite-security-update`.
