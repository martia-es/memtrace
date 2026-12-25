-- Medición del efecto de una regla de Mem (Fase 2.4, ADR-104). Una fila por regla y entorno activo: la causa que se cuenta, la
-- línea base y el momento en que se avisó de que no funciona. Se reinicia cuando cambia la activación. Idempotente.
CREATE TABLE IF NOT EXISTS lesson_effects (
    lesson_id      UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    environment    TEXT NOT NULL,
    version        INT NOT NULL,
    activated_at   TIMESTAMPTZ NOT NULL,
    -- paso y error del fallo; `silent` = falló sin error
    cause          JSONB NOT NULL,
    before_total   INT NOT NULL,
    before_failed  INT NOT NULL,
    not_working_at TIMESTAMPTZ,
    evaluated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (lesson_id, environment)
);
