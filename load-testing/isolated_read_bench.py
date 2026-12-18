#!/usr/bin/env python3
"""Prueba de carga de lectura en un stack aislado: no toca el clúster de desarrollo (ADR-109).

  python3 load-testing/isolated_read_bench.py [--traces 250000] [--users 100] [--duration 150] [--report informe.json]

Levanta en contenedores ClickHouse (con los topes de memoria de k8s/config), Postgres y Redis, aplica las migraciones,
carga trazas falsas con `seed_read_data.py` y arranca la API de esta rama en el Mac (puerto 13021). Mide con k6, con
`read_load.js`, dos veces con los mismos datos: sin caché (`READ_CACHE=off`) y con ella (Redis). Al terminar lo borra todo.
Necesita `docker` (o podman), `k6`, `node` y los paquetes de `api/` instalados.
"""

import argparse
import json
import os
import secrets
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import seed_read_data as seed  # noqa: E402

NET, CH, PG, RD = "mt-lt-net", "mt-lt-clickhouse", "mt-lt-postgres", "mt-lt-redis"
CH_PORT, PG_PORT, RD_PORT, API_PORT = 18123, 15432, 16379, 13021
PG_PASSWORD = "lt-password"


def run(*cmd, input_text=None, check=True, **kw):
    r = subprocess.run(cmd, input=input_text, capture_output=True, text=True, **kw)
    if check and r.returncode != 0:
        sys.exit(f"FALLO: {' '.join(cmd[:5])}...\n{r.stderr.strip() or r.stdout.strip()}")
    return r.stdout.strip()


class Stack:
    """Lo mismo que `Cluster` de load_gate.py, pero contra los contenedores: lo que usan `seed_read_data` y este script."""

    def psql(self, sql):
        return run("docker", "exec", "-i", PG, "psql", "-U", "memtrace", "-d", "memtrace_identity", "-At", "-v", "ON_ERROR_STOP=1", "-f", "-", input_text=sql)

    def clickhouse(self, query, check=True):
        return run("docker", "exec", CH, "clickhouse-client", "--query", query, check=check)


def start():
    run("docker", "network", "create", NET, check=False)
    config = ROOT / "k8s" / "config"
    run("docker", "run", "-d", "--name", CH, "--network", NET, "--memory", "2400m", "-p", f"127.0.0.1:{CH_PORT}:8123",
        "-e", "CLICKHOUSE_SKIP_USER_SETUP=1",
        "-v", f"{config / 'clickhouse-low-footprint.xml'}:/etc/clickhouse-server/config.d/low-footprint.xml:ro",
        "-v", f"{HERE / 'isolated-clickhouse-memory.xml'}:/etc/clickhouse-server/config.d/zz-memory.xml:ro",
        "-v", f"{config / 'clickhouse-query-limits.xml'}:/etc/clickhouse-server/users.d/query-limits.xml:ro",
        "clickhouse/clickhouse-server:24.3-alpine")
    run("docker", "run", "-d", "--name", PG, "--network", NET, "--memory", "256m", "-p", f"127.0.0.1:{PG_PORT}:5432",
        "-e", "POSTGRES_USER=memtrace", "-e", f"POSTGRES_PASSWORD={PG_PASSWORD}", "-e", "POSTGRES_DB=memtrace_identity",
        "postgres:16-alpine")
    run("docker", "run", "-d", "--name", RD, "--network", NET, "--memory", "192m", "-p", f"127.0.0.1:{RD_PORT}:6379",
        "redis:7.4-alpine", "--save", "", "--appendonly", "no", "--maxmemory", "128mb", "--maxmemory-policy", "allkeys-lru")
    st = Stack()
    for _ in range(60):
        if run("docker", "exec", CH, "clickhouse-client", "--query", "SELECT 1", check=False) == "1" and \
           run("docker", "exec", PG, "pg_isready", "-U", "memtrace", check=False):
            break
        time.sleep(2)
    time.sleep(3)
    st.clickhouse("CREATE DATABASE IF NOT EXISTS memtrace")
    for f in sorted((ROOT / "migrations" / "clickhouse").glob("*.sql")):
        run("docker", "exec", "-i", CH, "clickhouse-client", "--multiquery", input_text=f.read_text())
    st.psql("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())")
    for f in sorted((ROOT / "migrations" / "postgres").glob("*.sql")):
        st.psql(f.read_text())
    return st


def stop():
    for name in (CH, PG, RD):
        run("docker", "rm", "-f", name, check=False)
    run("docker", "network", "rm", NET, check=False)


def start_api(cache_on):
    env = {
        **os.environ,
        "CLICKHOUSE_URL": f"http://127.0.0.1:{CH_PORT}",
        "CLICKHOUSE_MAX_CONCURRENT_QUERIES": "4",
        "POSTGRES_HOST": "127.0.0.1", "POSTGRES_PORT": str(PG_PORT), "POSTGRES_USER": "memtrace",
        "POSTGRES_PASSWORD": PG_PASSWORD, "POSTGRES_DATABASE": "memtrace_identity",
        "AUTH_SECRET": secrets.token_urlsafe(24), "AUTH_URL": f"http://127.0.0.1:{API_PORT}", "AUTH_TRUST_HOST": "true",
    }
    if cache_on:
        env["REDIS_URL"] = f"redis://127.0.0.1:{RD_PORT}"
    else:
        env["READ_CACHE"] = "off"
    p = subprocess.Popen(["npx", "next", "start", "-p", str(API_PORT)], cwd=ROOT / "api", env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(90):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}/api/v1/health/ready", timeout=2)
            return p
        except urllib.error.HTTPError:
            return p
        except Exception:
            time.sleep(3)
    p.terminate()
    sys.exit("FALLO: la API no arrancó")


def smoke(env):
    """Si la API no puede leer ClickHouse todas las llamadas fallan en milisegundos y el p95 sale «bueno»: se aborta antes."""
    now = time.time()
    q = f"from={time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(now - 3600))}&to={time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(now))}"
    for path in (f"/metrics/overview?{q}", f"/errors/overview?{q}", f"/conversations?{q}&limit=50", f"/traces?{q}&limit=50"):
        url = f"{env['BASE']}/api/v1/experiments/{env['EXPERIMENT']}{path}"
        req = urllib.request.Request(url, headers={"cookie": f"authjs.session-token={env['SESSION']}"})
        try:
            urllib.request.urlopen(req, timeout=30)
        except Exception as e:
            sys.exit(f"FALLO: {path.split('?')[0]} no responde 200 ({e}): la medición no valdría")


def measure(label, users, duration, env):
    with tempfile.NamedTemporaryFile(suffix=".json") as summary:
        args = ["k6", "run", "--quiet", "--summary-export", summary.name]
        for k, v in {**env, "USERS": users, "DURATION": f"{duration}s", "REFRESH": 5}.items():
            args += ["-e", f"{k}={v}"]
        r = subprocess.run([*args, str(HERE / "read_load.js")], capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit(f"FALLO de k6: {r.stderr[-1500:]}")
        m = json.loads(Path(summary.name).read_text())["metrics"]
    out = {
        "label": label, "users": users,
        "requests_per_second": round(m["http_reqs"]["rate"], 1),
        "p50_ms": round(m["http_req_duration"]["med"]),
        "p95_ms": round(m["http_req_duration"]["p(95)"]),
        "error_pct": round(100 * m["http_req_failed"]["value"], 2),
    }
    print(f"{label:<12} {users} usuarios · {out['requests_per_second']} req/s · p50 {out['p50_ms']} ms · p95 {out['p95_ms']} ms · errores {out['error_pct']} %", flush=True)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--traces", type=int, default=150_000)
    ap.add_argument("--users", type=int, default=100)
    ap.add_argument("--duration", type=int, default=150)
    ap.add_argument("--keep", action="store_true", help="no borra los contenedores al terminar")
    ap.add_argument("--report")
    a = ap.parse_args()

    stop()
    results, api = [], None
    try:
        st = start()
        experiment = seed.create_project(st)
        started = time.time()
        for first in range(0, a.traces, 2_500):
            st.clickhouse(seed.INSERT.format(service=seed.SERVICE, experiment=experiment, start=first, count=min(2_500, a.traces - first)))
            if (first // 2_500) % 20 == 0:
                print(f"  {first + 2_500:>9,} / {a.traces:,} trazas ({time.time() - started:.0f} s)", flush=True)
            time.sleep(3)
        # que el cálculo de totales por hora (ADR-106) tenga hecho lo que le toca: los usa el overview de rangos largos
        print(st.clickhouse(f"SELECT uniqExact(TraceId), count() FROM memtrace.otel_traces WHERE ServiceName = '{seed.SERVICE}'"))
        session = secrets.token_urlsafe(32)
        st.psql(f"""INSERT INTO sessions ("userId", expires, "sessionToken") SELECT id, now() + interval '4 hours', '{session}' FROM users WHERE email = '{seed.EMAIL}';""")
        env = {"BASE": f"http://127.0.0.1:{API_PORT}", "EXPERIMENT": experiment, "SESSION": session}
        for label, cache_on in (("sin caché", False), ("con caché", True)):
            api = start_api(cache_on)
            try:
                smoke(env)
                measure("calentamiento", 5, 20, env)
                results.append(measure(label, a.users, a.duration, env))
            finally:
                api.terminate()
                api.wait()
                api = None
            if a.report:
                Path(a.report).write_text(json.dumps(results, indent=2))
    finally:
        if api:
            api.terminate()
        if not a.keep:
            stop()


if __name__ == "__main__":
    main()
