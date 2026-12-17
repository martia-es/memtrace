---
id: T-20261217-remove-topic-extraction
status: done
phase: F8 Operación en producción
review: human
files:
  - analytics/topic_extraction/
  - analytics/Dockerfile
  - analytics/pyproject.toml
  - analytics/README.md
  - k8s/80-topic-extraction.yaml
  - k8s/fit-initial-model-job.yaml
  - k8s/05-network-policies.yaml
  - kustomization.yaml
  - deploy/helm/memtrace/templates/80-topic-extraction.yaml
  - deploy/helm/memtrace/templates/05-network-policies.yaml
  - deploy/helm/memtrace/values.yaml
  - deploy/helm/memtrace/migrations/clickhouse/
  - migrations/clickhouse/026_drop_span_topics.sql
  - .github/workflows/publish-images.yml
  - scripts/prune-kind-images.py
  - api/src/
  - api/tests/
  - dashboard/tests/ui/
  - dashboard/scripts/dev-mock.mjs
  - docs/adrs/observability/adr-022-topic-extraction-bertopic.md
  - docs/adrs/README.md
  - docs-site/platform/
  - README.md
  - CONTRIBUTING.md
  - k8s/30-clickhouse-migrations.yaml
  - k8s/10-clickhouse-secret.yaml
  - deploy/helm/memtrace/templates/30-clickhouse-migrations.yaml
  - deploy/compose/generated/migrate-clickhouse.sh
  - docs/security-pending.md
  - docs/adrs/cybersecurity/adr-090-network-segmentation-and-collector-access.md
  - docs/adrs/storage/adr-084-data-protection-retention-masking-audit-and-export.md
  - docs/adrs/storage/adr-106-hourly-totals-for-overview-and-errors.md
  - docs/adrs/pricing/adr-025-model-pricing-catalog-sync.md
  - docs-site/.vitepress/theme/data/
approved_by: Marta
approved_on: 2026-12-17
fingerprint: 16059264f825
sessions: c17be532-4824-41d8-bea0-25855cc80172
accepted_by: Marta
accepted_on: 2026-12-17
---
# Eliminar la extracción de temáticas (topic-extraction)

## Request
"No, bórralo, no lo vamos a usar": quitar el CronJob `topic-extraction` (clustering BERTopic que agrupa
las respuestas por temática), porque el dashboard no lo muestra y no se va a mostrar.

## Clarifications
- Q: La tabla `span_topics` de ClickHouse y la migración 003: ¿qué hacemos? | A: Nueva migración que la borra (la 003 no se toca) | by: Marta
- Q: La API devuelve `byTopic` en el overview (contrato público): ¿lo quitamos? | A: Quitarlo del todo | by: Marta
- Q: El ADR-022 (BERTopic): ¿qué hacemos? | A: Marcarlo como reemplazado/retirado | by: Marta
- Q: ¿Cuándo se borra el CronJob del clúster? | A: Al desplegar la rama, cuando se valide | by: Marta

## Target shape
```
analytics/topic_extraction/            (borrado)
k8s/80-topic-extraction.yaml           (borrado)
k8s/fit-initial-model-job.yaml         (borrado)
deploy/helm/.../80-topic-extraction.yaml (borrado)
migrations/clickhouse/026_drop_span_topics.sql   DROP TABLE IF EXISTS memtrace.span_topics
```
- API: el overview ya no devuelve `byTopic`; el rollup deja de calcular la dimensión `topic`.
- ADR-022: estado `Superseded` con nota del motivo; fila actualizada en `docs/adrs/README.md`.
- `docs-site/` y `README.md` sin menciones a las temáticas. Helm y Kustomize siguen en paridad.
- Dashboard: sin cambios de UI (solo tests y mock que mencionan `byTopic: []`).

## Decisions
- Migración nueva `026` con DROP TABLE; la 003 queda como historial (clarificación 1).
- `byTopic` se elimina del contrato, dominio, consultas y rollup (clarificación 2).
- ADR-022 se conserva como historial, marcado retirado (clarificación 3).
- El CronJob se retira del clúster al aplicar los manifiestos nuevos (clarificación 4).

## Acceptance criteria
- [x] `grep -ri "topic.extraction\|byTopic\|span_topics"` solo deja migraciones (003, 013, 018, 026), ADRs históricos y la tarea | evidence: grep sobre el repo sin node_modules/dist
- [x] `api`: `npm run typecheck` y `npm test` pasan | evidence: tsc sin errores; 1423 passed, 263 skipped (una ejecución previa dio 1 fallo que no se repitió en dos ejecuciones más)
- [x] `dashboard`: `npm run typecheck` y `npm test` pasan | evidence: vue-tsc sin errores; 121 files, 1106 tests passed
- [x] `check-md-links.py` y `deploy/compose/sync.py --check` pasan | evidence: "238 Markdown files, no broken relative links" y "the Compose demo matches the Kubernetes manifests"
- [x] `check-helm-parity.py` pasa | evidence: "OK: el chart coincide con Kustomize (93 objetos de Kustomize, 91 del chart)"; `helm lint`: 1 chart linted, 0 failed
- [x] La migración 026 se prueba en un ClickHouse aislado, no en el del clúster | evidence: contenedor podman en el puerto 18123; migraciones 001-026 sin errores y `EXISTS TABLE memtrace.span_topics` = 0; `trace-purge` integración pasa
- [x] `overview-totals` (integración) no empeora | evidence: falla (140 en vez de 120 trazas) con y sin mis cambios, en dos contenedores ClickHouse 24.8 desechables; el fallo es anterior a esta tarea y queda pendiente aparte

## Assumptions
- [x] Hay que tocar más archivos de los previstos, porque sin ellos se rompe algo al borrar la tabla: el purger de la API | confirmed: Marta 2026-12-17
      (`ALTER TABLE span_topics DELETE`), los permisos de `retention_worker` y la lista de tablas de las migraciones
      (k8s, Helm y script de compose). También se quitan las menciones en docs, ADRs relacionados y el modelo de datos de docs-site.
- [x] Las filas viejas de la dimensión `topic` en el rollup se quedan; ya nadie las lee | confirmed: Marta 2026-12-17
- [x] Se retira también la imagen de topic-extraction del workflow de publicación y del script de limpieza | confirmed: Marta 2026-12-17

## Next step
Validar la rama `chore/remove-topic-extraction`, fusionar a main y desplegar (`make reset` no: solo `kubectl apply -k .` y borrar el CronJob `topic-extraction` con sus jobs).

## History
