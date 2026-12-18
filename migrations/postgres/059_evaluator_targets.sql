-- Objetivo de pass rate del evaluador (ADR-108, reemplaza ADR-060): el objetivo es una decisión sobre el evaluador, no sobre la
-- rúbrica de anotación humana (score config). Se identifica por (experimento, nombre del evaluador): el evaluador no es una
-- entidad en Postgres, sus scores viven en ClickHouse. Sin fila = objetivo por defecto (80 %). Idempotente.

INSERT INTO role_permissions (role_name, permission) VALUES
    ('technical', 'evaluator:manage')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS evaluator_targets (
    experiment_id    UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    evaluator_name   TEXT NOT NULL CHECK (char_length(evaluator_name) BETWEEN 1 AND 200),
    target_pass_rate DOUBLE PRECISION NOT NULL CHECK (target_pass_rate > 0 AND target_pass_rate <= 1),
    updated_by       UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (experiment_id, evaluator_name)
);

-- Copia los objetivos que ya estaban en score configs boolean (solo si la columna sigue ahí) y los retira de la rúbrica.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'score_configs' AND column_name = 'target_pass_rate') THEN
        -- Si hay una activa y una archivada con el mismo nombre, manda la activa y, entre iguales, la más reciente.
        INSERT INTO evaluator_targets (experiment_id, evaluator_name, target_pass_rate, updated_by)
        SELECT DISTINCT ON (experiment_id, name) experiment_id, name, target_pass_rate, created_by
          FROM score_configs
         WHERE target_pass_rate IS NOT NULL
         ORDER BY experiment_id, name, (archived_at IS NULL) DESC, updated_at DESC
        ON CONFLICT DO NOTHING;

        ALTER TABLE score_configs DROP CONSTRAINT IF EXISTS score_configs_target_boolean_only;
        ALTER TABLE score_configs DROP COLUMN target_pass_rate;
    END IF;
END $$;
