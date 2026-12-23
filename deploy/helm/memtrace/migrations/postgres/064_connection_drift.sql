-- Alerta de drift de conexiones (ADR-053): la traza donde se vio cada una, cuántas llamadas, a quién escribir y qué correos salieron.
-- Idempotente.

ALTER TABLE assistant_connections ADD COLUMN IF NOT EXISTS evidence_trace_id TEXT;
ALTER TABLE assistant_connections ADD COLUMN IF NOT EXISTS observed_calls BIGINT;
ALTER TABLE assistant_connections ADD COLUMN IF NOT EXISTS drift_emailed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS assistant_drift_recipients (
    experiment_id UUID PRIMARY KEY REFERENCES experiments(id) ON DELETE CASCADE,
    recipients    TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(recipients) <= 10),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- cuenta para el tope diario de correos de la organización, como alert_events y budget_notifications
CREATE TABLE IF NOT EXISTS connection_drift_emails (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    experiment_id UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    emailed       INTEGER NOT NULL,
    at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_connection_drift_emails ON connection_drift_emails(experiment_id, at);
