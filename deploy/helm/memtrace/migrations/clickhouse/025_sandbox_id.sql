-- Sandbox as a column (task T-20261216-harness-sandboxes). A harness that runs each task in a container reports it as
-- `container.name` (stable, one per task) and, when it creates it, `container.id`. The name is the identity; the id is the
-- fallback for a harness that only sends that. MATERIALIZED like Harness (024): calculated on insert, so the Collector
-- exporter does not change. A plain String, not LowCardinality: there is one sandbox per task, so it grows without bound.
ALTER TABLE memtrace.otel_traces
    ADD COLUMN IF NOT EXISTS SandboxId String MATERIALIZED
        if(SpanAttributes['container.name'] != '', SpanAttributes['container.name'], SpanAttributes['container.id']) CODEC(ZSTD(1)),
    ADD INDEX IF NOT EXISTS idx_sandbox_id SandboxId TYPE bloom_filter(0.01) GRANULARITY 1;

-- Rows already stored have no physical column: rewritten in the background
ALTER TABLE memtrace.otel_traces MATERIALIZE COLUMN SandboxId;
ALTER TABLE memtrace.otel_traces MATERIALIZE INDEX idx_sandbox_id;
