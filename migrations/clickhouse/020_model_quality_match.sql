-- Cruce del catálogo de precios con el ranking de calidad (ADR-025), calculado una vez al día por el job `model-quality-sync`
-- para que la API no lo haga al atender peticiones. Catálogo público derivado: sin tenant y sin TTL.
CREATE TABLE IF NOT EXISTS memtrace.model_quality_match
(
    ModelKey String CODEC(ZSTD(1)),
    ExactName String CODEC(ZSTD(1)),
    CandidateNames Array(String) CODEC(ZSTD(1)),
    UpdatedAt DateTime64(3) DEFAULT now64(3) CODEC(Delta, ZSTD(1))
)
ENGINE = ReplacingMergeTree(UpdatedAt)
ORDER BY ModelKey;
