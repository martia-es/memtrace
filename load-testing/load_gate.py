#!/usr/bin/env python3
"""MemTrace load gate (ADR-096). Fails if a threshold in `thresholds.json` is not met.

Against a cluster with MemTrace installed (`make up` or the Helm chart), this script:
  1. creates, in Postgres only, a user (`technical` profile), an organization, an experiment and an API key for this run;
  2. sends traces the same way a real agent does (SDK → ingest service → Collector → ClickHouse), using the simulated
     agents from `agent_load_test.py`;
  3. waits for them to reach ClickHouse and counts the ones that are missing;
  4. measures the p95 of the query API with a session of the created user;
  5. reads the Collector's memory from its own metrics.

Usage:
  python3 load-testing/load_gate.py [--namespace memtrace] [--agents 50] [--rounds 4] [--report report.json] [--no-fail]

Needs `kubectl` pointing at the cluster and the Python SDK (`pip install -e sdk/python`). No login needed: the session is
inserted into Postgres. Each run leaves a `load-gate-<id>` experiment and its traces; delete them with `--cleanup`.
"""

import argparse
import asyncio
import json
import logging
import secrets
import statistics
import subprocess
import sys
import time
import urllib.request
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "sdk" / "python"))
sys.path.insert(0, str(HERE))

API_PORT, INGEST_PORT, COLLECTOR_METRICS_PORT = 13001, 13002, 18888
logging.disable(
    logging.ERROR
)  # the simulated agents fail on purpose 5% of the time


def sh(*cmd, input_text=None, check=True):
    r = subprocess.run(cmd, input=input_text, capture_output=True, text=True)
    if check and r.returncode != 0:
        sys.exit(
            f"FAILED running {' '.join(cmd[:4])}...: {r.stderr.strip() or r.stdout.strip()}"
        )
    return r.stdout.strip()


class Cluster:
    def __init__(self, namespace):
        self.ns = namespace
        self.forwards = []

    def kubectl(self, *args, **kw):
        return sh("kubectl", "-n", self.ns, *args, **kw)

    def psql(self, sql):
        return self.kubectl(
            "exec",
            "-i",
            "postgres-0",
            "--",
            "psql",
            "-U",
            "memtrace",
            "-d",
            "memtrace_identity",
            "-At",
            "-v",
            "ON_ERROR_STOP=1",
            "-f",
            "-",
            input_text=sql,
        )

    def clickhouse(self, query, check=True):
        pw = sh(
            "kubectl",
            "-n",
            self.ns,
            "get",
            "secret",
            "clickhouse-credentials",
            "-o",
            "jsonpath={.data.password}",
        )
        pw = subprocess.run(
            ["base64", "-d"], input=pw, capture_output=True, text=True
        ).stdout
        return self.kubectl(
            "exec",
            "clickhouse-0",
            "-c",
            "clickhouse",
            "--",
            "clickhouse-client",
            "--password",
            pw,
            "--query",
            query,
            check=check,
        )

    def forward(self, target, local, remote):
        p = subprocess.Popen(
            ["kubectl", "-n", self.ns, "port-forward", target, f"{local}:{remote}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        self.forwards.append(p)
        for _ in range(50):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{local}/", timeout=1)
                return
            except urllib.error.HTTPError:
                return  # it answers (even a 404): the tunnel works
            except Exception:
                time.sleep(0.2)
        sys.exit(f"FAILED: could not open the tunnel to {target}")

    def close(self):
        for p in self.forwards:
            p.terminate()


def bootstrap(cl, run_id):
    """Creates the minimum in Postgres to ingest and query without going through login. Returns ids and credentials."""
    api_key = f"mtk_{secrets.token_urlsafe(24)}"
    session = secrets.token_urlsafe(32)
    service = f"load-gate-{run_id}"
    email = f"load-gate-{run_id}@example.test"
    out = cl.psql(f"""
WITH u AS (INSERT INTO users (name, email) VALUES ('Load gate {run_id}', '{email}') RETURNING id),
     o AS (INSERT INTO organizations (name) VALUES ('Load gate {run_id}') RETURNING id),
     m AS (INSERT INTO org_memberships (organization_id, user_id, role) SELECT o.id, u.id, 'org_admin' FROM o, u RETURNING 1),
     e AS (INSERT INTO experiments (organization_id, name, service_name) SELECT o.id, 'Load gate {run_id}', '{service}' FROM o RETURNING id),
     k AS (INSERT INTO api_keys (experiment_id, key_hash, key_prefix, created_by)
           SELECT e.id, '{sha256(api_key.encode()).hexdigest()}', '{api_key[:12]}', u.id FROM e, u RETURNING 1),
     x AS (INSERT INTO experiment_memberships (experiment_id, user_id, role) SELECT e.id, u.id, 'technical' FROM e, u RETURNING 1),
     s AS (INSERT INTO sessions ("userId", expires, "sessionToken") SELECT u.id, now() + interval '2 hours', '{session}' FROM u RETURNING 1)
SELECT e.id FROM e, m, k, x, s;
""")
    experiment_id = out.splitlines()[0].strip()
    return {
        "experiment_id": experiment_id,
        "service": service,
        "api_key": api_key,
        "session": session,
        "email": email,
    }


def cleanup(cl):
    cl.psql("""
DELETE FROM organizations WHERE name LIKE 'Load gate %';
DELETE FROM users WHERE email LIKE 'load-gate-%@example.test';
""")
    cl.clickhouse(
        "ALTER TABLE memtrace.otel_traces DELETE WHERE ServiceName LIKE 'load-gate-%' SETTINGS mutations_sync = 1"
    )
    print("Cleaned: load-gate organizations, users and traces deleted")


class CountingExporter:
    """Wraps the real OTLP exporter and counts the spans the SDK tries to send (what must reach ClickHouse)."""

    attempted = 0
    rejected = 0

    def __init__(self, inner):
        self.inner = inner

    def export(self, spans):
        result = self.inner.export(spans)
        CountingExporter.attempted += len(spans)
        if getattr(result, "name", "SUCCESS") != "SUCCESS":
            CountingExporter.rejected += len(spans)
        return result

    def shutdown(self):
        return self.inner.shutdown()

    def force_flush(self, timeout_millis=30000):
        return self.inner.force_flush(timeout_millis)


async def send_load(creds, agents, rounds, burst_spans, ingest_port):
    import agent_load_test as gen
    from memtrace import init_tracer, shutdown, trace_step
    from memtrace.adapters.outbound.otel.exporters import exporter_factory as factory

    real_build = factory.build_otlp_exporter
    factory.build_otlp_exporter = lambda *a, **k: CountingExporter(real_build(*a, **k))
    init_tracer(
        service_name=creds["service"],
        endpoint=f"http://127.0.0.1:{ingest_port}/api/v1/ingest",
        protocol="http/protobuf",
        headers={"authorization": f"Bearer {creds['api_key']}"},
    )
    runner = gen.LoadTestRunner(num_agents=agents)
    start = time.time()
    for r in range(rounds):
        await asyncio.gather(*[runner.run_agent(i) for i in range(agents)])

    @trace_step(name="Burst", step_type="tool")
    def burst(i):
        return i

    # burst with no waits: measures what ingestion can take, not the slowness of the simulated agents
    burst_start = time.time()
    for i in range(burst_spans):
        burst(i)
    shutdown()  # flush what is pending to the gateway
    return CountingExporter.attempted, CountingExporter.rejected, burst_start


def wait_for_spans(cl, service, expected, timeout):
    deadline, seen = time.time() + timeout, 0
    while time.time() < deadline:
        out = cl.clickhouse(
            f"SELECT count() FROM memtrace.otel_traces WHERE ServiceName = '{service}'",
            check=False,
        )
        seen = int(out) if out.isdigit() else 0  # ClickHouse down: nothing has arrived
        if seen >= expected:
            break
        time.sleep(2)
    return seen, time.time()


def query_p95(creds, api_port, samples):
    url = f"http://127.0.0.1:{api_port}/api/v1/experiments/{creds['experiment_id']}/metrics/overview"
    req = lambda: urllib.request.Request(
        url, headers={"cookie": f"authjs.session-token={creds['session']}"}
    )
    urllib.request.urlopen(
        req(), timeout=30
    ).read()  # warm-up (connections, permissions cache)
    times = []
    for _ in range(samples):
        t = time.time()
        urllib.request.urlopen(req(), timeout=30).read()
        times.append((time.time() - t) * 1000)
    times.sort()
    return times[min(len(times) - 1, int(len(times) * 0.95))], statistics.median(times)


def collector_rss_mb(metrics_port):
    body = (
        urllib.request.urlopen(f"http://127.0.0.1:{metrics_port}/metrics", timeout=10)
        .read()
        .decode()
    )
    for line in body.splitlines():
        if line.startswith("otelcol_process_memory_rss"):
            return float(line.split()[-1]) / 1024 / 1024
    sys.exit("FAILED: the Collector does not expose otelcol_process_memory_rss on :8888")


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--namespace", default="memtrace")
    ap.add_argument(
        "--agents", type=int, default=50, help="simultaneous agents per round"
    )
    ap.add_argument("--rounds", type=int, default=4)
    ap.add_argument(
        "--burst-spans",
        type=int,
        default=3000,
        help="spans sent with no waits, to measure ingestion",
    )
    ap.add_argument("--query-samples", type=int, default=40)
    ap.add_argument(
        "--wait",
        type=int,
        default=90,
        help="seconds for the traces to reach ClickHouse",
    )
    ap.add_argument("--thresholds", default=str(HERE / "thresholds.json"))
    ap.add_argument("--report", help="write the report as JSON")
    ap.add_argument(
        "--no-fail",
        action="store_true",
        help="only measure (to set thresholds); never fails",
    )
    ap.add_argument(
        "--cleanup",
        action="store_true",
        help="delete what earlier runs left behind and exit",
    )
    a = ap.parse_args()

    cl = Cluster(a.namespace)
    if a.cleanup:
        return cleanup(cl)
    run_id = secrets.token_hex(3)
    try:
        creds = bootstrap(cl, run_id)
        cl.forward("svc/api", API_PORT, 3001)
        cl.forward(
            "svc/ingest", INGEST_PORT, 3002
        )  # ingestion is its own service (ADR-098)
        cl.forward("deploy/otel-collector", COLLECTOR_METRICS_PORT, 8888)
        print(
            f"Load: {a.agents} agents × {a.rounds} rounds against {a.namespace} (service {creds['service']})"
        )
        expected, rejected, started = asyncio.run(
            send_load(creds, a.agents, a.rounds, a.burst_spans, INGEST_PORT)
        )
        seen, landed_at = wait_for_spans(cl, creds["service"], expected, a.wait)
        try:
            p95, p50 = query_p95(creds, API_PORT, a.query_samples)
        except Exception as e:  # the API does not answer (e.g. ClickHouse down): counts as a threshold miss, not a script failure
            print(f"The query API failed: {e}")
            p95 = p50 = 999999.0
        rss = collector_rss_mb(COLLECTOR_METRICS_PORT)
    finally:
        cl.close()

    elapsed = max(
        landed_at - started, 0.001
    )  # from the start of the burst until everything is in ClickHouse
    result = {
        "spans_sent": expected,
        "spans_rejected_by_gateway": rejected,
        "spans_in_clickhouse": seen,
        "spans_lost": max(expected - seen, 0),
        "burst_spans": a.burst_spans,
        "spans_per_second": round(a.burst_spans / elapsed, 1),
        "query_p95_ms": round(p95, 1),
        "query_p50_ms": round(p50, 1),
        "collector_rss_mb": round(rss, 1),
        "elapsed_s": round(elapsed, 1),
    }
    limits = json.loads(Path(a.thresholds).read_text())
    checks = [
        ("spans_lost", result["spans_lost"], "<=", limits["max_spans_lost"]),
        (
            "spans_per_second",
            result["spans_per_second"],
            ">=",
            limits["min_spans_per_second"],
        ),
        ("query_p95_ms", result["query_p95_ms"], "<=", limits["max_query_p95_ms"]),
        (
            "collector_rss_mb",
            result["collector_rss_mb"],
            "<=",
            limits["max_collector_rss_mb"],
        ),
    ]
    failed = []
    print(f"\n{'measure':<20}{'value':>12}{'threshold':>14}")
    for name, value, op, limit in checks:
        ok = value <= limit if op == "<=" else value >= limit
        print(
            f"{name:<20}{value:>12}{op + ' ' + str(limit):>14}  {'OK' if ok else 'FAIL'}"
        )
        if not ok:
            failed.append(name)
    result["failed"] = failed
    if a.report:
        Path(a.report).write_text(json.dumps(result, indent=2))
    if failed and not a.no_fail:
        sys.exit(f"\nFAILED: thresholds missed: {', '.join(failed)}")
    print("\nOK" if not failed else "\n(measured without failing: --no-fail)")


if __name__ == "__main__":
    main()
