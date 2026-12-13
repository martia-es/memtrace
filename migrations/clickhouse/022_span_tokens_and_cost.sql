-- Tokens, modelo y coste como columnas propias de cada span, con el precio del momento (ADR-025, actualización).
--
-- Antes la API leía el mapa `SpanAttributes` entero (con prompts y respuestas) para sumar tokens, y calculaba el coste al leer
-- con el precio de HOY. Ahora ambas cosas se fijan al insertar el span.

-- Precios listos para consultar al insertar: una fila por id del catálogo y otra, con prefijo `~`, por nombre normalizado.
-- Join en memoria (unos miles de filas); `join_any_take_last_row` hace que gane la última sincronización.
CREATE TABLE IF NOT EXISTS memtrace.model_price_lookup
(
    Key String,
    InputPrice Float64,
    OutputPrice Float64
)
ENGINE = Join(ANY, LEFT, Key)
SETTINGS join_any_take_last_row = 1;

-- La misma regla de nombres que `costOf` (api/src/domain/pricing.ts); un test de integración comprueba que coinciden.
-- `modelKey`: minúsculas, sin prefijo de proveedor ni versión de Bedrock, y lo que no es letra, cifra o punto, como guion.
CREATE FUNCTION IF NOT EXISTS memtrace_model_key AS (name) ->
    replaceRegexpOne(replaceRegexpOne(replaceRegexpAll(
        replaceRegexpOne(
            replaceAll(replaceRegexpOne(replaceRegexpOne(replaceRegexpOne(lower(trimBoth(name)), '^.*/', ''), '-v\\d+:\\d+$', ''), ':\\d+$', ''), '@', '-'),
            '^(?:[a-z]+\\.)+([a-z])', '\\1'),
        '[^a-z0-9.]+', '-'), '^-+', ''), '-+$', '');

-- Quita una fecha del final de la clave (no quita `mini`, `high`...: eso puede cambiar el precio).
CREATE FUNCTION IF NOT EXISTS memtrace_strip_date AS (key) ->
    replaceRegexpOne(replaceRegexpOne(replaceRegexpOne(replaceRegexpOne(key,
        '^(.+)-(?:20\\d\\d|\\d\\d)-\\d\\d-\\d\\d$', '\\1'),
        '^((?:.*-)?[^0-9-][^-]*)-\\d\\d-\\d\\d$', '\\1'),
        '^(.+)-20\\d{6}$', '\\1'),
        '^(.+-.+)-\\d{4}$', '\\1');

CREATE FUNCTION IF NOT EXISTS memtrace_price_key AS (name) ->
    replaceRegexpAll(memtrace_strip_date(memtrace_strip_date(memtrace_model_key(name))), '[^a-z0-9]', '');

-- Precio de un nombre: el exacto y, si no, el del nombre normalizado. NULL si no está en el catálogo.
CREATE FUNCTION IF NOT EXISTS memtrace_input_price AS (name) ->
    coalesce(joinGetOrNull('memtrace.model_price_lookup', 'InputPrice', toString(name)),
             joinGetOrNull('memtrace.model_price_lookup', 'InputPrice', concat('~', memtrace_price_key(name))));

CREATE FUNCTION IF NOT EXISTS memtrace_output_price AS (name) ->
    coalesce(joinGetOrNull('memtrace.model_price_lookup', 'OutputPrice', toString(name)),
             joinGetOrNull('memtrace.model_price_lookup', 'OutputPrice', concat('~', memtrace_price_key(name))));

-- Solo las llamadas al modelo cuestan. Se usa el precio del modelo que respondió y, si falta o no está en el catálogo, el pedido.
CREATE FUNCTION IF NOT EXISTS memtrace_span_cost AS (operation, response, request, input, output) ->
    if(operation != 'chat', NULL,
       coalesce(
           if(response = '', NULL, input * memtrace_input_price(response) + output * memtrace_output_price(response)),
           if(request = '', NULL, input * memtrace_input_price(request) + output * memtrace_output_price(request))));

-- Lo que debe haber en la tabla anterior según TODO el catálogo (conserva modelos que la fuente ya retiró, así que no vale
-- mirar solo el último envío). Entre varias filas con el mismo nombre normalizado gana la que no lleva prefijo ni fecha y, a
-- igualdad, el id menor (como `keyIndex` en la API). El worker de precios la vuelca tras cada sincronización.
CREATE VIEW IF NOT EXISTS memtrace.model_price_lookup_source AS
SELECT ModelId AS Key, InputPricePerToken AS InputPrice, OutputPricePerToken AS OutputPrice FROM memtrace.model_pricing FINAL
UNION ALL
SELECT concat('~', memtrace_price_key(ModelId)) AS Key,
    argMin(InputPricePerToken, (replaceRegexpAll(memtrace_model_key(ModelId), '[^a-z0-9]', '') != memtrace_price_key(ModelId) OR position(ModelId, '/') > 0, ModelId)) AS InputPrice,
    argMin(OutputPricePerToken, (replaceRegexpAll(memtrace_model_key(ModelId), '[^a-z0-9]', '') != memtrace_price_key(ModelId) OR position(ModelId, '/') > 0, ModelId)) AS OutputPrice
FROM memtrace.model_pricing FINAL
GROUP BY Key;

INSERT INTO memtrace.model_price_lookup SELECT * FROM memtrace.model_price_lookup_source;

-- Columnas del span. `CostUsd` es DEFAULT y no MATERIALIZED porque el catálogo puede llegar tarde y hay que poder rellenar
-- los spans sin precio con un UPDATE (analytics/model_pricing); una vez escrito no se vuelve a calcular.
ALTER TABLE memtrace.otel_traces
    ADD COLUMN IF NOT EXISTS Operation LowCardinality(String) MATERIALIZED SpanAttributes['gen_ai.operation.name'] CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS StepType LowCardinality(String) MATERIALIZED SpanAttributes['memtrace.step_type'] CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS RequestModel LowCardinality(String) MATERIALIZED SpanAttributes['gen_ai.request.model'] CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS ResponseModel LowCardinality(String) MATERIALIZED SpanAttributes['gen_ai.response.model'] CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS ToolName LowCardinality(String) MATERIALIZED SpanAttributes['gen_ai.tool.name'] CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS McpServer LowCardinality(String) MATERIALIZED SpanAttributes['memtrace.mcp_server'] CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS InputTokens UInt64 MATERIALIZED toUInt64OrZero(SpanAttributes['gen_ai.usage.input_tokens']) CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS OutputTokens UInt64 MATERIALIZED toUInt64OrZero(SpanAttributes['gen_ai.usage.output_tokens']) CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS TotalTokens UInt64 MATERIALIZED if(mapContains(SpanAttributes, 'gen_ai.usage.total_tokens'), toUInt64OrZero(SpanAttributes['gen_ai.usage.total_tokens']), toUInt64OrZero(SpanAttributes['gen_ai.usage.input_tokens']) + toUInt64OrZero(SpanAttributes['gen_ai.usage.output_tokens'])) CODEC(ZSTD(1)),
    ADD COLUMN IF NOT EXISTS CostUsd Nullable(Float64) DEFAULT memtrace_span_cost(SpanAttributes['gen_ai.operation.name'], SpanAttributes['gen_ai.response.model'], SpanAttributes['gen_ai.request.model'], toUInt64OrZero(SpanAttributes['gen_ai.usage.input_tokens']), toUInt64OrZero(SpanAttributes['gen_ai.usage.output_tokens'])) CODEC(ZSTD(1));

-- En una instalación nueva, el Job `dedupe-otel-traces` copia estas columnas a `otel_traces_v2` antes de sustituir la tabla.

-- Los spans ya guardados: se escriben una vez, con el precio de hoy.
ALTER TABLE memtrace.otel_traces
    MATERIALIZE COLUMN Operation,
    MATERIALIZE COLUMN StepType,
    MATERIALIZE COLUMN RequestModel,
    MATERIALIZE COLUMN ResponseModel,
    MATERIALIZE COLUMN ToolName,
    MATERIALIZE COLUMN McpServer,
    MATERIALIZE COLUMN InputTokens,
    MATERIALIZE COLUMN OutputTokens,
    MATERIALIZE COLUMN TotalTokens,
    MATERIALIZE COLUMN CostUsd;
