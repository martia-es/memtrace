-- Tipo de run de evaluación (ADR-103, ampliado): `quality` (por defecto) o `redteam`. Lo envía el SDK al abrir el run
-- (`run_experiment(kind=...)`; `memtrace.redteam` pone `redteam`) y la API valida la lista. Es un campo del run, no se
-- deduce del nombre, para que un tipo nuevo no dependa de una convención de nombres. Los runs ya subidos con el prefijo
-- `redteam/` pasan a `redteam` una sola vez, aquí; el resto queda en `quality`. Sin cambios en ClickHouse. Idempotente.
ALTER TABLE dataset_runs ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'quality';
UPDATE dataset_runs SET kind = 'redteam' WHERE kind = 'quality' AND name LIKE 'redteam/%';
ALTER TABLE dataset_runs DROP CONSTRAINT IF EXISTS dataset_runs_kind_check;
ALTER TABLE dataset_runs ADD CONSTRAINT dataset_runs_kind_check CHECK (kind IN ('quality', 'redteam'));
CREATE INDEX IF NOT EXISTS idx_dataset_runs_kind ON dataset_runs(dataset_id, kind);
