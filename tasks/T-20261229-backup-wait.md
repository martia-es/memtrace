---
id: T-20261229-backup-wait
status: in_progress
phase: Operación en producción (F8, ADR-096)
review: human
files:
  - k8s/87-backup.yaml
  - deploy/helm/memtrace/templates/87-backup.yaml
  - deploy/helm/memtrace/Chart.yaml
  - docs-site/platform/operations.md
  - docs-site/es/platform/operations.md
approved_by: Marta
approved_on: 2026-12-29
fingerprint: dfafe3afc6d3
sessions: c3ce1bf1-810a-4c7d-9115-a50d9a8fb311
---
# Las copias esperan a la base de datos (v0.6.1)

## Request
"sii" a: "¿Preparo el arreglo de las copias y la publicación de la v0.6.1?"

## Clarifications
- Q: ¿Preparo el arreglo de las copias y la publicación de la v0.6.1 (imágenes públicas)? | A: sii | by: Marta

## Target shape
```
# al empezar cada job de copia y de restore-check
until pg_isready -h postgres -U memtrace; do sleep 3; done                      # Postgres
until curl -fsS -u "backup:$PW" "$api/backup/status" >/dev/null; do sleep 3; done   # ClickHouse
```
Después: appVersion 0.6.1, merge a main, tag v0.6.1.

## Decisions
- La espera no tiene tope propio: la corta `activeDeadlineSeconds` del job.
- Causa comprobada en k3s: un pod nuevo tarda unos 3 s en tener acceso de red (el primer pg_isready falla, el segundo no).

## Acceptance criteria
- [ ] `check-helm-parity.py` pasa
- [ ] En la EC2, las dos copias manuales terminan y aparecen en el bucket S3

## Assumptions
- [ ] La misma espera se añade a los dos jobs de restore-check

## Next step
Aprobación de Marta.

## History
