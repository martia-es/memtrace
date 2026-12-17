-- Se retira la extracción de temáticas (ADR-022): nadie escribe ni lee `span_topics`.
-- Las temáticas ya calculadas se pierden; la 003 se conserva como historial del esquema.
DROP TABLE IF EXISTS memtrace.span_topics;
