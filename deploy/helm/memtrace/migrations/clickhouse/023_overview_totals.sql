-- Totales por hora para Overview y Errores (ADR-106).
--
-- Sumar al insertar contaría dos veces los spans reenviados (ADR-099). En su lugar, cada inserción solo MARCA la hora como
-- cambiada, y el job `rollup-overview` la recalcula entera desde los spans sin duplicados y sustituye lo que hubiera. Mientras una
-- hora está marcada y sin recalcular, la API la calcula en vivo.

CREATE TABLE IF NOT EXISTS memtrace.overview_dirty_hours
(
    ServiceName LowCardinality(String) CODEC(ZSTD(1)),
    ExperimentId LowCardinality(String) CODEC(ZSTD(1)),
    Hour DateTime CODEC(Delta, ZSTD(1)),
    MarkedAt DateTime64(3) DEFAULT now64(3) CODEC(ZSTD(1))
)
ENGINE = ReplacingMergeTree(MarkedAt)
ORDER BY (ServiceName, ExperimentId, Hour)
TTL Hour + toIntervalDay(365);

-- Una fila por hora, desglose (`Dim`: total, model, tool, topic, error) y clave. Las filas vigentes de una hora son las que
-- tienen el `ComputedAt` de su fila `total`, que se escribe la última.
CREATE TABLE IF NOT EXISTS memtrace.overview_hours
(
    ServiceName LowCardinality(String) CODEC(ZSTD(1)),
    ExperimentId LowCardinality(String) CODEC(ZSTD(1)),
    Hour DateTime CODEC(Delta, ZSTD(1)),
    Dim LowCardinality(String),
    Key Array(String) CODEC(ZSTD(1)),
    ComputedAt DateTime64(3) CODEC(ZSTD(1)),
    N UInt64,
    Errs UInt64,
    SpanN UInt64,
    InTok UInt64,
    OutTok UInt64,
    TotTok UInt64,
    Cost Nullable(Float64),
    ConfSum Float64,
    Mcp String CODEC(ZSTD(1)),
    FirstMs Int64,
    LastMs Int64,
    Latency AggregateFunction(quantilesTDigestIf(0.5, 0.95, 0.99), UInt64, UInt8) CODEC(ZSTD(1)),
    TraceSet AggregateFunction(uniqExactIf, UInt64, UInt8) CODEC(ZSTD(1)),
    ConvSet AggregateFunction(uniqExactIf, UInt64, UInt8) CODEC(ZSTD(1)),
    FailedTraceSet AggregateFunction(uniqExactIf, UInt64, UInt8) CODEC(ZSTD(1)),
    FailedConvSet AggregateFunction(uniqExactIf, UInt64, UInt8) CODEC(ZSTD(1))
)
ENGINE = ReplacingMergeTree(ComputedAt)
ORDER BY (ServiceName, ExperimentId, Hour, Dim, Key)
TTL Hour + toIntervalDay(365);

-- Un span con error marca también la hora anterior: puede convertir a su padre, de esa hora, en un fallo propagado.
CREATE MATERIALIZED VIEW IF NOT EXISTS memtrace.overview_dirty_hours_mv
TO memtrace.overview_dirty_hours
AS SELECT
    ServiceName,
    ExperimentId,
    arrayJoin(if(StatusCode = 'STATUS_CODE_ERROR', [toStartOfHour(toDateTime(Timestamp)), toStartOfHour(toDateTime(Timestamp)) - 3600], [toStartOfHour(toDateTime(Timestamp))])) AS Hour
FROM memtrace.otel_traces
GROUP BY ServiceName, ExperimentId, Hour;

-- Los spans ya guardados: se marcan todas sus horas y el job las calcula en su primera pasada.
INSERT INTO memtrace.overview_dirty_hours (ServiceName, ExperimentId, Hour)
SELECT ServiceName, ExperimentId, toStartOfHour(toDateTime(Timestamp)) AS Hour
FROM memtrace.otel_traces
GROUP BY ServiceName, ExperimentId, Hour;
