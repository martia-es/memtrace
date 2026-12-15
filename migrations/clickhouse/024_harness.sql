-- Harnesses (task T-20261215-harness-foundation).
-- 1) Revision accepts the current OTel name (`vcs.ref.head.revision`) and the deprecated one the SDKs still send
--    (`vcs.repository.ref.revision`, ADR-065).
-- 2) Harness: service.name of the spans that carry a harness signal (any `weldon.*` attribute), '' otherwise.
-- Both are MATERIALIZED, like ConversationId (002), Revision (011) and UserId (016): calculated on insert, so the
-- Collector exporter (explicit column list) does not change.
ALTER TABLE memtrace.otel_traces
    MODIFY COLUMN Revision LowCardinality(String) MATERIALIZED
        if(ResourceAttributes['vcs.ref.head.revision'] != '', ResourceAttributes['vcs.ref.head.revision'], ResourceAttributes['vcs.repository.ref.revision']) CODEC(ZSTD(1));

ALTER TABLE memtrace.otel_traces
    ADD COLUMN IF NOT EXISTS Harness LowCardinality(String) MATERIALIZED
        if(arrayExists(k -> startsWith(k, 'weldon.'), mapKeys(SpanAttributes)), ServiceName, '') CODEC(ZSTD(1)),
    ADD INDEX IF NOT EXISTS idx_harness Harness TYPE bloom_filter(0.01) GRANULARITY 1;

-- Rows already stored have no physical column: rewritten in the background
ALTER TABLE memtrace.otel_traces MATERIALIZE COLUMN Revision;
ALTER TABLE memtrace.otel_traces MATERIALIZE COLUMN Harness;
ALTER TABLE memtrace.otel_traces MATERIALIZE INDEX idx_harness;
