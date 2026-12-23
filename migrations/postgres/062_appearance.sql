-- Apariencia (R6): avatar del asistente por organización y preferencias de cada persona.
-- La URL efectiva del avatar vive en `organizations.theme` (assistantAvatarUrl) para viajar con el tema.
CREATE TABLE IF NOT EXISTS organization_assistant_avatars (
    organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    upload          BYTEA NOT NULL,
    upload_mime     TEXT NOT NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id        UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    assistant_mode TEXT CHECK (assistant_mode IN ('bubble', 'dock', 'fullscreen')),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
