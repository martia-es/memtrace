#!/usr/bin/env python3
"""Datos para la prueba de carga de lectura: un proyecto aparte con trazas falsas repartidas en los últimos 29 días.

  python3 load-testing/seed_read_data.py [--traces 1000000]   crea usuario, organización, experimento y trazas
  python3 load-testing/seed_read_data.py --clean              lo borra todo (no toca otros proyectos)

El usuario es falso y solo existe en el Postgres local; la sesión la crea `run_read.py` en cada ejecución.
"""

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from load_gate import Cluster  # noqa: E402

SERVICE = "load-test-read"
NAME = "Load test (read)"
EMAIL = "load-test-read@example.test"
# lotes pequeños y con pausa: cargando seguido, ClickHouse llega a su tope de memoria y rechaza inserciones
BATCH = 10_000
PAUSE_SECONDS = 6

# Cuatro spans por traza (raíz, llamada al modelo, herramienta, llamada al modelo). Tres trazas por conversación.
INSERT = """
INSERT INTO memtrace.otel_traces
    (Timestamp, TraceId, SpanId, ParentSpanId, SpanName, SpanKind, ServiceName, ResourceAttributes, ScopeName,
     SpanAttributes, Duration, StatusCode, StatusMessage)
WITH
    lower(hex(MD5(concat('lt-trace-', toString(n))))) AS trace,
    -- los turnos de una conversación van seguidos (un par de minutos entre ellos)
    600 + cityHash64(intDiv(n, 3), 'time') % (29 * 86400) - (n % 3) * 120 AS age,
    cityHash64(n, 'error') % 100 < 3 AS failed,
    600 + cityHash64(n, 'latency') % 5000 AS ms,
    ['claude-haiku-5-5', 'claude-sonnet-5-5', 'gpt-4o', 'gpt-4o-mini'][1 + cityHash64(n, 'model') % 4] AS model,
    200 + cityHash64(n, 'in') % 3000 AS tokens_in,
    50 + cityHash64(n, 'out') % 800 AS tokens_out,
    concat('conv-', toString(intDiv(n, 3))) AS conversation,
    concat('user-', toString(cityHash64(intDiv(n, 3)) % 5000)) AS end_user,
    ['turn', 'model', 'search_docs', 'model'][s] AS name
SELECT
    now64(9) - toIntervalSecond(age) + toIntervalMillisecond((s - 1) * intDiv(ms, 4)),
    trace,
    substring(lower(hex(MD5(concat(trace, toString(s))))), 1, 16),
    if(s = 1, '', substring(lower(hex(MD5(concat(trace, '1')))), 1, 16)),
    name,
    'SPAN_KIND_INTERNAL',
    '{service}',
    map('service.name', '{service}', 'memtrace.experiment_id', '{experiment}'),
    'memtrace',
    multiIf(
        s = 1, map('memtrace.step_type', 'agent', 'gen_ai.operation.name', 'invoke_agent',
                   'gen_ai.conversation.id', conversation, 'enduser.id', end_user,
                   'memtrace.input', concat('"Pregunta de prueba número ', toString(n), '"'),
                   'memtrace.output', concat('"', repeat('respuesta de prueba ', 8), '"')),
        s = 3, map('memtrace.step_type', 'tool', 'gen_ai.operation.name', 'execute_tool',
                   'gen_ai.tool.name', 'search_docs', 'gen_ai.conversation.id', conversation, 'enduser.id', end_user),
        map('memtrace.step_type', 'llm', 'gen_ai.operation.name', 'chat', 'gen_ai.provider.name', 'test',
            'gen_ai.request.model', model, 'gen_ai.conversation.id', conversation, 'enduser.id', end_user,
            'gen_ai.usage.input_tokens', toString(tokens_in), 'gen_ai.usage.output_tokens', toString(tokens_out),
            'gen_ai.usage.total_tokens', toString(tokens_in + tokens_out),
            'gen_ai.input.messages', concat('[{{"role":"user","content":"', repeat('texto de entrada ', 10), '"}}]'),
            'gen_ai.output.messages', concat('"', repeat('texto de salida ', 10), '"'))),
    toUInt64(if(s = 1, ms, intDiv(ms, 4))) * 1000000,
    if(failed AND s IN (1, 3), 'STATUS_CODE_ERROR', 'STATUS_CODE_UNSET'),
    if(failed AND s IN (1, 3), 'timeout de prueba', '')
FROM (SELECT number AS n, arrayJoin([1, 2, 3, 4]) AS s FROM numbers({start}, {count}))
"""


def experiment_id(cl):
    return cl.psql(f"SELECT id FROM experiments WHERE service_name = '{SERVICE}';")


def create_project(cl):
    cl.psql(f"""
WITH u AS (INSERT INTO users (name, email) VALUES ('{NAME}', '{EMAIL}') RETURNING id),
     o AS (INSERT INTO organizations (name) VALUES ('{NAME}') RETURNING id),
     m AS (INSERT INTO org_memberships (organization_id, user_id, role) SELECT o.id, u.id, 'org_admin' FROM o, u RETURNING 1),
     e AS (INSERT INTO experiments (organization_id, name, service_name) SELECT o.id, '{NAME}', '{SERVICE}' FROM o RETURNING id),
     x AS (INSERT INTO experiment_memberships (experiment_id, user_id, role) SELECT e.id, u.id, 'technical' FROM e, u RETURNING 1)
SELECT 1 FROM m, x;
""")
    return experiment_id(cl)


def clean(cl):
    cl.psql(f"""
DELETE FROM organizations WHERE name = '{NAME}';
DELETE FROM users WHERE email = '{EMAIL}';
""")
    # los totales por hora (ADR-106) van después de los spans: es lo derivado de ellos
    for table in ("otel_traces_trace_id_ts", "conversation_time_range", "otel_traces", "overview_dirty_hours", "overview_hours"):
        # la tabla auxiliar no tiene ServiceName: se borran sus filas por TraceId antes que los spans
        where = (
            f"TraceId IN (SELECT TraceId FROM memtrace.otel_traces WHERE ServiceName = '{SERVICE}')"
            if table == "otel_traces_trace_id_ts"
            else f"ServiceName = '{SERVICE}'"
        )
        cl.clickhouse(f"ALTER TABLE memtrace.{table} DELETE WHERE {where} SETTINGS mutations_sync = 1")
    print("Limpio: proyecto, usuario, sesiones y trazas de la prueba de carga eliminados")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--namespace", default="memtrace")
    ap.add_argument("--traces", type=int, default=1_000_000)
    ap.add_argument("--clean", action="store_true")
    a = ap.parse_args()

    cl = Cluster(a.namespace)
    if a.clean:
        return clean(cl)
    if experiment_id(cl):
        sys.exit("Ya hay datos de prueba: ejecuta antes `make load-clean`")
    experiment = create_project(cl)
    started = time.time()
    for start in range(0, a.traces, BATCH):
        count = min(BATCH, a.traces - start)
        cl.clickhouse(INSERT.format(service=SERVICE, experiment=experiment, start=start, count=count))
        print(f"  {start + count:>9,} / {a.traces:,} trazas ({time.time() - started:.0f} s)", flush=True)
        time.sleep(PAUSE_SECONDS)
    print(
        cl.clickhouse(
            f"SELECT uniqExact(TraceId), count() FROM memtrace.otel_traces WHERE ServiceName = '{SERVICE}'"
        )
    )


if __name__ == "__main__":
    main()
