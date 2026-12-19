-- Tokens de acceso personales (ADR-110): permiten a la herramienta de una persona (p. ej. su Claude Code vía MCP)
-- leer MemTrace con los permisos de esa persona. Solo lectura, caducan y se pueden revocar.
-- Solo se guarda el hash (SHA-256); el valor en claro se muestra una única vez al crearlo.

CREATE TABLE IF NOT EXISTS access_tokens (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    token_hash   TEXT NOT NULL UNIQUE,
    token_prefix TEXT NOT NULL, -- primeros caracteres, solo para reconocerlo en la UI (no es secreto)
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL,
    last_used_at TIMESTAMPTZ,
    revoked_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_access_tokens_user ON access_tokens(user_id) WHERE revoked_at IS NULL;
