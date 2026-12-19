---
id: T-20261219-dataset-organize
status: done
phase: Fase 1 (M3, datasets)
depends_on: T-20261219-dataset-import
review: human
files:
  - migrations/postgres/061_dataset_folders.sql
  - kustomization.yaml
  - deploy/helm/memtrace/migrations/postgres/
  - api/src/domain/
  - api/src/adapters/
  - api/src/application/ports/
  - api/src/app/api/v1/experiments/
  - api/tests/
  - dashboard/src/application/
  - dashboard/src/adapters/
  - dashboard/src/ui/pages/DatasetsPage.vue
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs/ui-conventions.md
  - docs/backlog.md
  - docs/roadmap.md
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-19
fingerprint: 57dc24920f3d
sessions: 81e9de8b-3092-4f74-b229-a8b75bfe3548
accepted_by: Marta
accepted_on: 2026-12-19
---
# Datasets: carpetas de un nivel, renombrar y duplicar

## Request
«De los datasets, ¿qué queda?» → M3 del backlog; «hazlo todo». Esta tarea es la mitad de organización; la importación es `T-20261219-dataset-import`.

## Clarifications
- Q: ¿Carpetas para los datasets? | A: «Sí, carpetas de un nivel (Recomendada)» | by: Marta
- Q: ¿Se hace antes la propuesta de interfaz en el canvas? | A: «Sí, propuesta primero (Recomendada)»; las carpetas, renombrar y duplicar salen en la pizarra 65 ya existente y la 151 muestra el selector de carpeta; aprobadas con «ok» | by: Marta
- Q: Detalles menores (qué copia «duplicar», qué pasa al borrar una carpeta) | A: decididos por Claude por el mandato «sé autónomo»; quedan en Assumptions | by: Marta

## Target shape
Pizarra 65 (Datasets como ficheros): fila de carpetas encima de la cuadrícula y, al pasar el ratón por una tarjeta, iconos duplicar, renombrar y borrar.

Datos (migración `061_dataset_folders.sql`):

```sql
CREATE TABLE dataset_folders (id UUID PRIMARY KEY, experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  name TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (experiment_id, name));
ALTER TABLE datasets ADD COLUMN folder_id UUID REFERENCES dataset_folders(id) ON DELETE SET NULL;
```

API (con el patrón existente de `datasets/`, permiso `dataset:write`):

```
GET/POST   /experiments/{id}/dataset-folders
PATCH/DEL  /experiments/{id}/dataset-folders/{folderId}
PATCH      /experiments/{id}/datasets/{datasetId}          { name?, category?, folderId? }
POST       /experiments/{id}/datasets/{datasetId}/duplicate → dataset nuevo
```

Dashboard: tarjetas de carpeta (filtran la cuadrícula), mover un dataset a una carpeta, renombrar en el sitio y duplicar.

## Decisions
- Carpetas de un nivel, sin anidar, atadas al experimento (clarificación 1). Se actualiza la convención «sin carpetas» de `docs/ui-conventions.md`.
- Renombrar y mover amplían el `PATCH` existente en vez de crear endpoints nuevos, siguiendo el patrón de `category`.
- No hace falta ADR: sigue el patrón de `category` y no cambia ningún contrato público existente.

## Acceptance criteria
- [x] La migración 061 aplica y revierte sin tocar datos de datasets existentes (probado en un ClickHouse/Postgres aislado, nunca a mano en la base del clúster) | evidence: Postgres 16 desechable (podman, puerto 55432) con 001-061 aplicadas sin error; 061 reaplicada («already exists, skipping»); `BEGIN; DROP COLUMN folder_id; DROP TABLE dataset_folders; ROLLBACK` válido; registrada en `kustomization.yaml` y en el chart (`check-helm-parity` OK, `migrations-registered` 3 passed). No se tocó la base del clúster
- [x] Crear, renombrar y borrar carpetas; mover un dataset a una carpeta y sacarlo; borrar una carpeta deja sus datasets sin carpeta | evidence: `tests/integration/dataset-folders.test.ts` contra Postgres real (4 tests: nombre único por experimento, mover y sacar, borrar carpeta conserva datasets, cascada al borrar el experimento); `tests/http/dataset-organize-routes.test.ts` (12 tests: 409, 404, 403, 401); pruebas de la página (crear, renombrar, borrar y filtrar por carpeta)
- [x] Renombrar un dataset y duplicarlo (copia de los items de la última versión) desde la tarjeta | evidence: ruta `duplicate` probada (copia los items de la última versión, misma carpeta y categoría, «(copy 2)» si ya existe); prueba de página «renames, moves and duplicates a dataset from its card». No visto en un navegador real
- [x] `npm run typecheck`, `npm test` en `api/` y en `dashboard/` pasan, con pruebas de repositorio, servicio y rutas | evidence: api typecheck limpio y «Tests 1493 passed | 276 skipped»; dashboard typecheck limpio, «Tests 1177 passed», build «built in 2.39s»; integración Postgres (promotion, commit, folders) «Tests 14 passed»
- [x] `docs/ui-conventions.md`, `docs/backlog.md` (M3), la guía de datasets de `docs-site/` y el modelo de datos reflejan lo nuevo | evidence: actualizados `ui-conventions` (sección 8), `backlog` (M3 hecho), `roadmap`, `docs-site/platform/evaluation.md` y `api.md`; `check-md-links` «OK: 283 Markdown files, no broken relative links»

## Assumptions
- [x] Duplicar crea un dataset nuevo «<nombre> (copy)» con los items de la última versión (queda en v2.0, como cualquier alta); no copia runs ni versiones anteriores | confirmed: Marta 2026-12-19
- [x] Nombre único por experimento para las carpetas (índice único en BD, 409) y al renombrar un dataset (409, sin distinguir mayúsculas). Crear un dataset con un nombre repetido sigue permitido, como hasta ahora, para no romper a los SDK; «duplicar» numera la copia («(copy 2)») | confirmed: Marta 2026-12-19
- [x] Borrar una carpeta no borra sus datasets: pasan a «sin carpeta» | confirmed: Marta 2026-12-19
- [x] La carpeta de un dataset es visible para todos los que ven el experimento (no hay carpetas privadas) | confirmed: Marta 2026-12-19

## Next step
Marta valida con el plan de pruebas, `/confirm` y `/accept`; después se fusiona a main sin subirla.

## History
- 2026-12-19: creada.
- 2026-12-19: implementada y verificada; se amplió `files` (puertos de la API, `kustomization.yaml`, chart, capa de red del dashboard, `docs/roadmap.md`) y Marta reaprobó.
