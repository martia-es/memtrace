#!/usr/bin/env python3
"""Fake customer that proves the raw email is never stored (`make demo-pii`).

Sends three traces with the same fake email (in a prompt, in a tool result and in an error) through the SDK, then reads
ClickHouse, Postgres and Kafka. Exits 1 if the raw email is anywhere, a masked case is missing or a store cannot be read.

    python3 scripts/demo_pii.py                                   # Compose demo (make demo)
    MEMTRACE_API_KEY=... python3 scripts/demo_pii.py --target k8s --service my-agent
"""

import argparse
import json
import os
import secrets
import string
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EMAIL = "cliente.falso@example.com"
MASK = "****"
DEMO_API_KEY = "mtk_demo_memtrace_local_only"
DEMO_SERVICE = "asistente-soporte"

# span name -> (label, sentence that carries the email)
CASES = {
    "pii_prompt": ("prompt", "Mi correo es {}"),
    "pii_tool_result": ("resultado tool", "Correo del cliente: {}"),
    "pii_error": ("error", "No se pudo avisar a {}"),
}

# Each script counts the lines with the email ($1, lowercase). NUL bytes are split first: busybox awk stops at them.
COUNT = """tr '\\000' '\\n' | awk -v e="$1" 'index(tolower($0), e) { n++ } END { print n + 0 }'"""
CLICKHOUSE = 'clickhouse-client --password "$CLICKHOUSE_PASSWORD" --database memtrace'
POSTGRES_SCAN = (
    'set -o pipefail; PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U "$POSTGRES_USER" -d memtrace_identity --data-only | '
    + COUNT
)
# $2 is the run marker: it must be found, which proves the topic was really read.
KAFKA_SCAN = (
    "set -o pipefail; KAFKA_HEAP_OPTS=-Xmx128m /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 "
    "--topic otel-traces --from-beginning --timeout-ms 10000 | tr '\\000' '\\n' | "
    """awk -v e="$1" -v m="$2" 'index(tolower($0), e) { n++ } index($0, m) { s = 1 } END { print n + 0, s + 0 }'"""
)


class Failure(Exception):
    pass


def shell(target: str, service: str, script: str, *args: str) -> str:
    """Runs a shell script inside the container of a store and returns its output."""
    if target == "compose":
        base = ["docker", "compose", "-f", str(ROOT / "deploy/compose/docker-compose.yml"), "exec", "-T", service]
    else:
        base = ["kubectl", "-n", os.getenv("NS", "memtrace"), "exec", f"statefulset/{service}", "--"]
    done = subprocess.run([*base, "sh", "-c", script, "sh", *args], capture_output=True, timeout=600)
    if done.returncode != 0:
        error = done.stderr.decode(errors="replace").strip()[-500:]
        raise Failure(f"no se pudo leer {service}: {error}")
    return done.stdout.decode(errors="replace")


def query(target: str, sql: str) -> str:
    return shell(target, "clickhouse", f'{CLICKHOUSE} -q "$1"', sql)


def send(run_id: str) -> None:
    sys.path.insert(0, str(ROOT / "sdk/python"))
    try:
        import memtrace
    except ImportError as error:
        raise Failure(f"falta el SDK de Python ({error}): pip install -e sdk/python") from error

    memtrace.init_tracer(service_name=os.environ["MEMTRACE_SERVICE_NAME"])

    @memtrace.trace_step(name="pii_prompt", step_type="llm")
    def ask() -> None:
        memtrace.trace_llm_call(
            provider="openai",
            model="fake-model",
            input_tokens=10,
            output_tokens=5,
            input_messages=[{"role": "user", "content": CASES["pii_prompt"][1].format(EMAIL)}],
            output_messages=[{"role": "assistant", "content": "Recibido."}],
        )

    @memtrace.trace_step(name="pii_tool_result", step_type="tool")
    def lookup() -> dict:
        return {"contacto": CASES["pii_tool_result"][1].format(EMAIL)}

    @memtrace.trace_step(name="pii_error", step_type="tool")
    def notify() -> None:
        raise ConnectionError(CASES["pii_error"][1].format(EMAIL))

    with memtrace.session(run_id):
        ask()
        lookup()
        try:
            notify()
        except ConnectionError:
            pass
    memtrace.shutdown()


def stored_spans(target: str, run_id: str, timeout: float = 90) -> list:
    """The spans of this run, waiting for the three of them to reach ClickHouse."""
    sql = (
        "SELECT SpanName, SpanAttributes, StatusMessage, Events.Attributes AS Events FROM otel_traces "
        f"WHERE SpanAttributes['gen_ai.conversation.id'] = '{run_id}' FORMAT JSONEachRow"
    )
    deadline = time.monotonic() + timeout
    while True:
        spans = [json.loads(line) for line in query(target, sql).splitlines()]
        if set(CASES) <= {s["SpanName"] for s in spans}:
            return spans
        if time.monotonic() > deadline:
            raise Failure(f"las trazas no llegaron a ClickHouse en {timeout:.0f} s (¿API key, nombre de servicio, puerto?)")
        time.sleep(2)


def masked_cases(spans: list) -> dict:
    """label -> True when the sentence of that case is stored with the mask in place of the email."""
    result = {}
    for name, (label, sentence) in CASES.items():
        own = [s for s in spans if s["SpanName"] == name]
        # The error must show up in the status message, not only in some other field.
        text = json.dumps([s["StatusMessage"] if name == "pii_error" else s for s in own], ensure_ascii=False)
        result[label] = sentence.format(MASK) in text
    return result


def scan(target: str, run_id: str) -> dict:
    """store -> places (tables, topic) where the raw email appears."""
    tables = query(
        target,
        "SELECT name FROM system.tables WHERE database = 'memtrace' AND engine NOT LIKE '%View' "
        "AND engine NOT IN ('Distributed', 'Kafka', 'Null')",
    ).split()
    if not tables:
        raise Failure("no se encontró ninguna tabla en ClickHouse")

    found: dict = {"ClickHouse": [], "Postgres": [], "Kafka": []}
    for table in tables:
        script = f'set -o pipefail; {CLICKHOUSE} -q "SELECT * FROM \\`{table}\\` FORMAT TSVRaw" | {COUNT}'
        if int(shell(target, "clickhouse", script, EMAIL)):
            found["ClickHouse"].append(f"memtrace.{table}")
    if int(shell(target, "postgres", POSTGRES_SCAN, EMAIL)):
        found["Postgres"].append("memtrace_identity")
    leaks, read = shell(target, "kafka", KAFKA_SCAN, EMAIL, run_id).split()
    if not int(read):
        raise Failure("las trazas de esta prueba no están en el tópico otel-traces: Kafka no se pudo comprobar")
    if int(leaks):
        found["Kafka"].append("otel-traces")
    return found


def report(masked: dict, found: dict) -> bool:
    for label, ok in masked.items():
        print(f"{label:<16}{f'enmascarado ({MASK})  OK' if ok else 'SIN enmascarar  FALLA'}")
    print("email crudo     " + " · ".join(f"{store} {len(places)}" for store, places in found.items()))
    for store, places in found.items():
        for place in places:
            print(f"FALLA: email crudo en {store}: {place}")
    passed = all(masked.values()) and not any(found.values())
    print("PASA" if passed else "FALLA")
    return passed


def configure(target: str, service: str) -> None:
    """Environment of the SDK. Content capture is forced on: without it the check would prove nothing."""
    if target == "compose":
        key, service = DEMO_API_KEY, service or DEMO_SERVICE
    else:
        key = os.getenv("MEMTRACE_API_KEY", "")
        if not key or not service:
            raise Failure("en Kubernetes hacen falta MEMTRACE_API_KEY y SERVICE=<nombre de servicio del experimento>")
    port = os.getenv("MEMTRACE_DEMO_PORT", "8080")
    os.environ.setdefault("MEMTRACE_OTLP_ENDPOINT", f"http://localhost:{port}/api/v1/ingest")
    os.environ.update(
        MEMTRACE_ENABLED="true",
        MEMTRACE_OTLP_PROTOCOL="http/protobuf",
        MEMTRACE_OTLP_HEADERS=f"authorization=Bearer {key}",
        MEMTRACE_SERVICE_NAME=service,
        MEMTRACE_CAPTURE_CONTENT="true",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--target", choices=["compose", "k8s"], default="compose")
    parser.add_argument("--service", default="", help="service name of the experiment (required with --target k8s)")
    args = parser.parse_args()
    # Letters only, so that no masking pattern can match the marker.
    run_id = "demo-pii-" + "".join(secrets.choice(string.ascii_lowercase) for _ in range(12))
    try:
        configure(args.target, args.service)
        print(f"Cliente falso: {EMAIL}  (conversación {run_id})")
        send(run_id)
        masked = masked_cases(stored_spans(args.target, run_id))
        passed = report(masked, scan(args.target, run_id))
    except (Failure, OSError, subprocess.TimeoutExpired, ValueError) as error:
        sys.exit(f"FALLA: {error}")
    sys.exit(0 if passed else 1)


if __name__ == "__main__":
    main()
