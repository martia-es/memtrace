-- Declarado contra desplegado (ADR-113): fichas firmadas por agente y entorno, y sus diferencias con las trazas. Idempotente.

CREATE TABLE IF NOT EXISTS approved_scopes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    experiment_id   UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    environment     TEXT NOT NULL,
    -- los bytes exactos que se firmaron (JSON canónico) y su SHA-256; TEXT y no JSONB para que no se reescriban
    content_text    TEXT NOT NULL,
    hash            TEXT NOT NULL,
    approved_by     UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    superseded_at   TIMESTAMPTZ,
    mutated_at      TIMESTAMPTZ,
    mutation_reason TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS approved_scopes_current ON approved_scopes (experiment_id, environment) WHERE superseded_at IS NULL;
CREATE INDEX IF NOT EXISTS approved_scopes_history ON approved_scopes (experiment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS scope_findings (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_id      UUID NOT NULL REFERENCES approved_scopes(id) ON DELETE CASCADE,
    experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    environment   TEXT NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('prompt', 'model', 'connection', 'mutation')),
    subject       TEXT NOT NULL,
    approved      TEXT,
    observed      TEXT NOT NULL,
    trace_id      TEXT,
    first_seen_at TIMESTAMPTZ NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    emailed_at    TIMESTAMPTZ,
    UNIQUE (scope_id, kind, subject, observed)
);
CREATE INDEX IF NOT EXISTS scope_findings_experiment ON scope_findings (experiment_id, created_at DESC);

-- cuenta para el tope diario de correos de la organización, como connection_drift_emails
CREATE TABLE IF NOT EXISTS scope_finding_emails (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    emailed       INTEGER NOT NULL,
    at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_scope_finding_emails ON scope_finding_emails(experiment_id, at);
