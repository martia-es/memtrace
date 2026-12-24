-- Modelo de IA de cada organización para generar ejemplos de dataset (ADR-111). La clave se guarda cifrada
-- (AES-256-GCM, MEMTRACE_SECRETS_KEY): en la base de datos y en las copias no hay texto claro. Idempotente.

CREATE TABLE IF NOT EXISTS organization_llm_settings (
    organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    base_url        TEXT NOT NULL,
    model           TEXT NOT NULL,
    api_key_sealed  TEXT NOT NULL,
    updated_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
