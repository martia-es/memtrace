-- Carpetas de un nivel para agrupar los datasets de un experimento (propuesta 65 del canvas, backlog M3).
-- Un dataset está en una carpeta o en ninguna (`folder_id` NULL). Borrar una carpeta NO borra sus datasets: pasan a
-- «sin carpeta». El nombre es único por experimento. Idempotente.
CREATE TABLE IF NOT EXISTS dataset_folders (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    name          TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (experiment_id, name)
);

ALTER TABLE datasets ADD COLUMN IF NOT EXISTS folder_id UUID REFERENCES dataset_folders(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS datasets_folder_idx ON datasets (folder_id);
