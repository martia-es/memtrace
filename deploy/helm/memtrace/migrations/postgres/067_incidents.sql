-- Registro de incidentes graves (AI Act, arts. 72-73). Idempotente.
-- Un incidente no se borra: si no era grave queda como `dismissed`.
CREATE TABLE IF NOT EXISTS incidents (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    experiment_id   UUID NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    title           TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
    description     TEXT NOT NULL DEFAULT '',
    severity        TEXT NOT NULL DEFAULT 'unassessed' CHECK (severity IN ('unassessed', 'serious', 'death', 'widespread')),
    status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'notified', 'closed', 'dismissed')),
    owner_user_id   UUID REFERENCES users(id) ON DELETE SET NULL,
    aware_at        TIMESTAMPTZ NOT NULL,
    notified_at     TIMESTAMPTZ,
    alert_rule_id   UUID REFERENCES alert_rules(id) ON DELETE SET NULL,
    -- copia del nombre: la evidencia sigue legible aunque la regla se borre
    alert_name      TEXT,
    trace_ids       TEXT[] NOT NULL DEFAULT '{}',
    created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS incidents_org_idx ON incidents (organization_id, experiment_id);
CREATE INDEX IF NOT EXISTS incidents_pending_idx ON incidents (status) WHERE status IN ('open', 'investigating');

CREATE TABLE IF NOT EXISTS incident_events (
    id          BIGSERIAL PRIMARY KEY,
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor_label TEXT NOT NULL,
    kind        TEXT NOT NULL,
    detail      TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS incident_events_idx ON incident_events (incident_id, id);

-- Direcciones extra (p. ej. legal) que reciben los avisos de plazo de los incidentes de la organización.
CREATE TABLE IF NOT EXISTS incident_recipients (
    organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    emails          TEXT[] NOT NULL DEFAULT '{}'
);

-- Un aviso de cada tipo por incidente: `assigned:<userId>`, `halfway`, `day_before`.
CREATE TABLE IF NOT EXISTS incident_notices (
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,
    sent_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (incident_id, kind)
);

INSERT INTO role_permissions (role_name, permission) VALUES
    ('technical', 'incident:manage'),
    ('governance', 'incident:manage'),
    ('org_admin', 'incident:manage')
ON CONFLICT DO NOTHING;
