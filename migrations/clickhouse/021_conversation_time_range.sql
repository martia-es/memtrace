-- Fechas de cada conversación (primer y último span). Las cifras de una conversación se calculan sobre sus spans, y el
-- almacén está ordenado por servicio y hora: sin estas fechas hay que recorrer toda la retención para encontrarlos, lo que
-- con un millón de trazas costaba más de 2 GiB de memoria por cada petición de la lista.
-- Mismo patrón que `otel_traces_trace_id_ts`: una vista materializada la rellena y repetir filas no cambia el resultado.
CREATE TABLE IF NOT EXISTS memtrace.conversation_time_range
(
    ServiceName LowCardinality(String) CODEC(ZSTD(1)),
    ExperimentId LowCardinality(String) CODEC(ZSTD(1)),
    ConversationId String CODEC(ZSTD(1)),
    Start SimpleAggregateFunction(min, DateTime64(9)),
    End SimpleAggregateFunction(max, DateTime64(9))
)
ENGINE = AggregatingMergeTree
ORDER BY (ServiceName, ExperimentId, ConversationId)
TTL toDateTime(End) + toIntervalDay(365);

CREATE MATERIALIZED VIEW IF NOT EXISTS memtrace.conversation_time_range_mv
TO memtrace.conversation_time_range
AS SELECT
    ServiceName,
    ExperimentId,
    ConversationId,
    min(Timestamp) AS Start,
    max(Timestamp) AS End
FROM memtrace.otel_traces
WHERE ConversationId != ''
GROUP BY ServiceName, ExperimentId, ConversationId;

-- Las conversaciones ya guardadas
INSERT INTO memtrace.conversation_time_range
SELECT ServiceName, ExperimentId, ConversationId, min(Timestamp), max(Timestamp)
FROM memtrace.otel_traces
WHERE ConversationId != ''
GROUP BY ServiceName, ExperimentId, ConversationId
SETTINGS max_bytes_before_external_group_by = 500000000;
