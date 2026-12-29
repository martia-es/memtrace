---
id: T-20261229-prod-jobs
status: done
phase: Operación en producción (F8, ADR-096)
depends_on: T-20261229-release-062
review: human
files:
  - deploy/helm/memtrace/templates/
  - deploy/helm/memtrace/Chart.yaml
  - deploy/terraform/aws-ec2/variables.tf
  - k8s/05-network-policies.yaml
  - k8s/81-model-pricing-sync.yaml
  - k8s/82-health-probe.yaml
  - k8s/83-retention-purge.yaml
  - k8s/84-alerts-evaluate.yaml
  - k8s/86-model-quality-sync.yaml
  - k8s/89-maintain-otel-traces.yaml
  - k8s/90-mem-episodes.yaml
  - k8s/91-mem-discovery.yaml
  - k8s/92-rollup-overview.yaml
  - docs-site/platform/operations.md
  - docs-site/es/platform/operations.md
approved_by: Marta
approved_on: 2026-12-29
fingerprint: 76b8c18724aa
sessions: c3ce1bf1-810a-4c7d-9115-a50d9a8fb311
accepted_by: Marta
accepted_on: 2026-12-29
---
# Copia de ClickHouse a S3 y tareas programadas en producción (v0.6.3)

## Request
"Sii crea una tarea para arreglar todo"

## Clarifications
- Q: ¿Hasta dónde llega la tarea: arreglar y publicar v0.6.3 y actualizar el servidor, o solo el código? | A: Arreglar y publicar | by: Marta
- Q: ¿Incluyo que las tareas programadas esperen a tener red antes de empezar? | A: Sí, incluirlo | by: Marta

## Target shape
Problemas vistos en la EC2 con v0.6.2:
- La copia de ClickHouse no sube a S3 (`connection refused`): el pod `clickhouse` no tiene salida a internet.
- `mem-episodes`, `mem-discovery`, `model-pricing-sync` y `model-quality-sync` usan `imagePullPolicy: Never` en el chart.
- Las tareas fallan si arrancan antes de que se aplique la red (~3 s).

```
NetworkPolicy clickhouse-internet: app=clickhouse -> TCP 443 fuera de la red interna
Chart: imagePullPolicy: Never -> {{ .Values.imagePullPolicy }}
CronJobs: initContainer que espera a su base de datos (Postgres o ClickHouse)
v0.6.3 publicada -> MEMTRACE_VERSION=v0.6.3 + install.sh en la EC2
```

## Decisions
- La salida de ClickHouse se limita al puerto 443; un S3 compatible en otro puerto no queda cubierto.
- En el chart, esa regla solo existe si `backup.s3.bucket` está configurado; en Kustomize (desarrollo) no se añade.
- `k8s/` pasa de `Never` a `IfNotPresent` en esas cuatro tareas: la paridad exige que coincida con el chart, y en kind las imágenes cargadas a mano se siguen usando.
- Un Secret `backup-s3` creado a mano también cuenta como bucket configurado (tras `helm upgrade`).
- Fuera: `feat/test-rule`, `feat/declared-vs-deployed`.

## Acceptance criteria
- [x] `check-helm-parity.py` y `helm lint` pasan | evidence: paridad OK (96/94 objetos, secretos vacíos en copia temporal); helm lint 0 fallos
- [x] El workflow "Publish images" del tag v0.6.3 termina bien | evidence: run 52607642676 success
- [x] En la EC2, las copias de Postgres y ClickHouse aparecen en S3 | evidence: memtrace_identity-20261229T205335Z.dump y clickhouse-20261229T205335Z/metadata.json en el bucket
- [x] En la EC2, `mem-episodes`, `mem-discovery`, `model-pricing-sync` y `model-quality-sync` terminan bien lanzadas a mano | evidence: los cuatro jobs `-now` Complete (2 episodios, 5469 precios)
- [x] En la EC2, una tarea lanzada a mano no falla por arrancar sin red | evidence: 7 jobs lanzados a mano, todos Complete, incluido alerts-evaluate

## Assumptions
- [x] La salida a internet de ClickHouse es aceptable solo por el puerto 443 y solo con bucket configurado | confirmed: Marta 2026-12-29
- [x] La espera se añade solo a los CronJobs, no a las migraciones | confirmed: Marta 2026-12-29

## Next step
Publicado y desplegado. Falta `/confirm` y `/accept` de Marta. No probada la restauración de las copias.

## History
