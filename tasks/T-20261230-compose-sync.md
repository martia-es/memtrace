---
id: T-20261230-compose-sync
status: done
phase: Operación en producción (F8, ADR-096)
review: human
files:
  - deploy/compose/generated/migrate-clickhouse.sh
  - .github/workflows/compose-demo.yml
approved_by: Marta
approved_on: 2026-12-30
fingerprint: c351c8660930
sessions: 4f8ea7ac-3f64-4f43-a4f2-19dca18bbabc
accepted_by: Marta
accepted_on: 2026-12-30
---
# Demo Compose: migración de ClickHouse al día y comprobada en CI

## Request
"arregla el script de migración desfasado de la demo Compose"

## Clarifications
- Q: ¿Además de regenerarlo, se añade una comprobación en CI? | A: Regenerar y añadir CI | by: Marta

## Target shape
    deploy/compose/generated/migrate-clickhouse.sh   # regenerado: añade los usuarios sync_worker, maintenance_worker y rollup_worker
    .github/workflows/compose-demo.yml               # `python3 deploy/compose/sync.py --check` en PR y push a main

## Decisions
- El script se regenera con `sync.py`; no se edita a mano ni se toca `k8s/`.
- Workflow propio y pequeño, que se dispara con cambios en `k8s/**`, `deploy/compose/**` o el propio workflow.

## Acceptance criteria
- [x] `python3 deploy/compose/sync.py --check` termina con código 0 | evidence: `OK: the Compose demo matches the Kubernetes manifests`, exit 0
- [x] La demo Compose arranca de cero con el script nuevo (`make demo`) y `make demo-pii` da PASA | evidence: demo=0, PASA exit 0, usuarios sync_worker, maintenance_worker y rollup_worker creados
- [x] El paso del workflow falla con el script antiguo y pasa con el nuevo (comprobado en local) | evidence: antes exit 1 (`Out of date: migrate-clickhouse.sh`), después exit 0; en GitHub Actions aún sin ejecutar

## Assumptions
- none

## Next step
Marta: `/accept`; después fusionar a main y mirar la primera ejecución del workflow.

## History
