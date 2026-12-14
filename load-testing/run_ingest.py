#!/usr/bin/env python3
"""Prueba de carga de ingesta: sube las trazas por segundo hasta que un nivel no se aguanta.

  python3 load-testing/run_ingest.py [--levels 100,250,500] [--duration 300] [--report informe.json]

Un nivel se aguanta si durante todo el nivel no se pierde ningún span, no se rechaza ninguna petición, k6 llega al ritmo
pedido y lo enviado está en ClickHouse menos de 60 s después de terminar. Necesita k6 y `kubectl` apuntando al clúster.
Crea un proyecto y una API key propios, sube el límite de peticiones de `ingest` mientras dura y al final lo deja todo
como estaba.
"""

import argparse
import json
import secrets
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from load_gate import Cluster, bootstrap  # noqa: E402

PORT = 13012
LIMIT_VAR = "INGEST_RATE_LIMIT_PER_MINUTE"
# contenedores que se miden
PARTS = ("ingest", "otel-collector", "kafka", "otel-collector-writer", "clickhouse")
# en este orden: la tabla auxiliar no tiene ServiceName y los totales por hora (ADR-106) son lo derivado de los spans
TABLES = ("otel_traces_trace_id_ts", "conversation_time_range", "otel_traces", "overview_dirty_hours", "overview_hours")
MAX_DELAY = 60
MIN_FREE_GB = 10


def containers(cl):
    """CPU y memoria de cada pieza, según el kubelet (vale también para imágenes sin shell)."""
    node = cl.kubectl("get", "nodes", "-o", "jsonpath={.items[0].metadata.name}")
    stats = json.loads(cl.kubectl("get", "--raw", f"/api/v1/nodes/{node}/proxy/stats/summary"))
    out = {}
    for pod in stats["pods"]:
        if pod["podRef"]["namespace"] != cl.ns:
            continue
        for c in pod.get("containers", []):
            if c["name"] in PARTS:
                out[c["name"]] = (c["cpu"].get("usageNanoCores", 0) / 1e9, c["memory"].get("workingSetBytes", 0) / 1024**2)
    return out


def restarts(cl):
    out = cl.kubectl(
        "get", "pods", "-o",
        r'jsonpath={range .items[*]}{range .status.containerStatuses[*]}{.name}{" "}{.restartCount}{"\n"}{end}{end}',
    )
    found = {}
    for line in out.splitlines():
        name, count = line.split()
        if name in PARTS:
            found[name] = found.get(name, 0) + int(count)
    return found


class Sampler(threading.Thread):
    """Guarda el máximo de CPU y memoria de cada pieza mientras corre un nivel."""

    def __init__(self, cl):
        super().__init__(daemon=True)
        self.cl, self.done, self.peak = cl, threading.Event(), {}

    def run(self):
        while not self.done.wait(10):
            try:
                sample = containers(self.cl)
            except (SystemExit, ValueError):  # el API server no contesta bajo carga: se pierde una muestra
                continue
            for name, (cpu, mem) in sample.items():
                old = self.peak.get(name, (0, 0))
                self.peak[name] = (max(cpu, old[0]), max(mem, old[1]))


def stored(cl, service, level):
    """Spans distintos ya en ClickHouse (una reentrega de Kafka no cuenta dos veces), o None si no contesta."""
    out = cl.clickhouse(
        "SELECT uniqExact(cityHash64(TraceId, SpanId)) FROM memtrace.otel_traces "
        f"WHERE ServiceName = '{service}' AND ScopeName = '{level}'",
        check=False,
    )
    return int(out) if out.isdigit() else None


def free_gb(cl):
    out = cl.kubectl("exec", "clickhouse-0", "-c", "clickhouse", "--", "df", "-Pk", "/var/lib/clickhouse")
    return int(out.splitlines()[-1].split()[3]) / 1024**2


def run_level(cl, rate, a, creds):
    level = f"lvl-{rate}"
    env = {
        "BASE": f"http://127.0.0.1:{PORT}", "API_KEY": creds["api_key"], "SERVICE": creds["service"],
        "LEVEL": level, "RATE": rate, "BATCH": a.batch, "DURATION": f"{a.duration}s",
    }
    crashed_before = restarts(cl)
    sampler = Sampler(cl)
    with tempfile.NamedTemporaryFile(suffix=".json") as summary:
        args = ["k6", "run", "--quiet", "--summary-export", summary.name]
        for k, v in env.items():
            args += ["-e", f"{k}={v}"]
        sampler.start()
        r = subprocess.run([*args, str(HERE / "ingest_load.js")], capture_output=True, text=True)
        ended = time.time()
        sampler.done.set()
        if r.returncode != 0:
            sys.exit(f"FALLO de k6: {r.stderr[-2000:]}")
        m = json.loads(Path(summary.name).read_text())["metrics"]
    sent = int(m.get("spans_sent", {}).get("count", 0))
    # se espera hasta 5 minutos para distinguir lo que llega tarde de lo que se ha perdido
    seen, delay = 0, None
    while time.time() - ended < 300:
        seen = stored(cl, creds["service"], level) or seen
        if seen >= sent:
            delay = round(time.time() - ended)
            break
        time.sleep(3)
    after = restarts(cl)
    result = {
        "traces_per_second": rate,
        "achieved_traces_per_second": round(sent / 5 / a.duration),
        "spans_sent": sent,
        "spans_lost": max(sent - seen, 0),
        "delay_s": delay,
        "requests_failed": int(m.get("requests_failed", {}).get("count", 0)),
        "requests_not_sent": int(m.get("dropped_iterations", {}).get("count", 0)),
        "request_p95_ms": round(m["http_req_duration"]["p(95)"]),
        "request_max_ms": round(m["http_req_duration"]["max"]),
        "peak_cores_and_mb": {n: [round(c, 2), round(mb)] for n, (c, mb) in sorted(sampler.peak.items())},
        "restarted": [n for n, c in after.items() if c > crashed_before.get(n, 0)],
    }
    result["held"] = (
        sent > 0
        and result["spans_lost"] == 0
        and result["requests_failed"] == 0
        and result["requests_not_sent"] == 0
        and delay is not None
        and delay <= MAX_DELAY
        and not result["restarted"]
    )
    return result


def cleanup(cl, service, run_id):
    cl.psql(f"""
DELETE FROM organizations WHERE name = 'Load gate {run_id}';
DELETE FROM users WHERE email = 'load-gate-{run_id}@example.test';
""")
    for table in TABLES:
        where = (
            f"TraceId IN (SELECT TraceId FROM memtrace.otel_traces WHERE ServiceName = '{service}')"
            if table == "otel_traces_trace_id_ts"
            else f"ServiceName = '{service}'"
        )
        # sin esperar en la consulta: un borrado grande puede chocar con el tope de memoria y ClickHouse lo reintenta solo
        cl.clickhouse(f"ALTER TABLE memtrace.{table} DELETE WHERE {where} SETTINGS mutations_sync = 0")
        deadline = time.time() + 900
        while cl.clickhouse(f"SELECT count() FROM system.mutations WHERE table = '{table}' AND NOT is_done", check=False) != "0":
            if time.time() > deadline:
                print(f"AVISO: el borrado de {table} sigue en curso (system.mutations)")
                break
            time.sleep(5)
    print("Limpio: proyecto, API key y trazas de la prueba eliminados")


def set_limit(cl, value):
    cl.kubectl("set", "env", "deploy/ingest", f"{LIMIT_VAR}={value}" if value else f"{LIMIT_VAR}-")
    cl.kubectl("rollout", "status", "deploy/ingest", "--timeout=180s")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--namespace", default="memtrace")
    ap.add_argument("--levels", default="100,250,500,1000,2000,4000,8000,10000", help="trazas por segundo")
    ap.add_argument("--duration", type=int, default=300, help="segundos por nivel")
    ap.add_argument("--batch", type=int, default=100, help="trazas por petición (100 = 500 spans, un lote del SDK)")
    ap.add_argument("--report", help="escribe el informe en JSON")
    a = ap.parse_args()

    cl = Cluster(a.namespace)
    run_id = secrets.token_hex(3)
    previous = cl.kubectl(
        "get", "deploy", "ingest", "-o",
        f'jsonpath={{.spec.template.spec.containers[0].env[?(@.name=="{LIMIT_VAR}")].value}}',
    )
    creds = bootstrap(cl, run_id)
    results = []
    try:
        set_limit(cl, 1_000_000)
        for rate in [int(x) for x in a.levels.split(",")]:
            if free_gb(cl) < MIN_FREE_GB:
                print(f"Quedan menos de {MIN_FREE_GB} GB de disco: se para aquí")
                break
            cl.forward("svc/ingest", PORT, 3002)  # túnel nuevo por nivel: uno saturado puede quedarse colgado
            try:
                result = run_level(cl, rate, a, creds)
            except SystemExit as e:  # el clúster deja de responder: es un resultado, no un fallo del script
                print(f"{rate:>6} trazas/s · el clúster dejó de responder ({e})")
                break
            cl.close()
            cl.forwards.clear()
            results.append(result)
            print(json.dumps(result), flush=True)
            if a.report:
                Path(a.report).write_text(json.dumps(results, indent=2))
            if not result["held"]:
                break
    finally:
        cl.close()
        set_limit(cl, previous)
        cleanup(cl, creds["service"], run_id)


if __name__ == "__main__":
    main()
