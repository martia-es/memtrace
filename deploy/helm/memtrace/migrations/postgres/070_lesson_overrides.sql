-- Probar una regla sin aprobar en el agente real (ADR-071, ampliación). Igual que `prompt_overrides`: el token nace en
-- MemTrace, caduca en minutos, está atado a un agente, una regla y una versión, y solo se guarda su hash. Idempotente.

CREATE TABLE IF NOT EXISTS lesson_overrides (
    token_hash       TEXT PRIMARY KEY,
    experiment_id    UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    lesson_id        UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    version          INT NOT NULL CHECK (version >= 1),
    created_by       UUID REFERENCES users(id) ON DELETE SET NULL,
    expires_at       TIMESTAMPTZ NOT NULL,
    resolved_count   INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_lesson_overrides_expires ON lesson_overrides(expires_at);
