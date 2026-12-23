-- Token de GitLab de cada agente para desplegar desde MemTrace (ADR-064). Se guarda cifrado (AES-256-GCM, clave
-- MEMTRACE_SECRETS_KEY en el entorno de la API): en la base de datos y en las copias de seguridad no hay texto claro.
-- Idempotente.

CREATE TABLE IF NOT EXISTS agent_ci_credentials (
    experiment_id         UUID PRIMARY KEY REFERENCES experiments(id) ON DELETE CASCADE,
    -- el token solo vale para este repositorio: si cambia la URL del agente hay que volver a guardarlo
    repo_url              TEXT NOT NULL,
    token_sealed          TEXT NOT NULL,
    webhook_secret_sealed TEXT NOT NULL,
    updated_by            UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Id de la ejecución en el proveedor (pipeline de GitLab): es lo que el webhook devuelve para enlazar el resultado.
ALTER TABLE deploy_runs ADD COLUMN IF NOT EXISTS provider_run_id TEXT;
CREATE INDEX IF NOT EXISTS idx_deploy_runs_provider_run ON deploy_runs(experiment_id, provider_run_id) WHERE provider_run_id IS NOT NULL;
