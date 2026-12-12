#!/usr/bin/env python3
"""Prueba de carga de lectura: sube usuarios simulados hasta que el p95 de la API pase de 500 ms.

  python3 load-testing/run_read.py [--levels 10,25,50] [--duration 150] [--refresh 30] [--report informe.json]

Necesita k6, `kubectl` apuntando al clúster y los datos de `seed_read_data.py`. Cada nivel es una ejecución de
`read_load.js`; además anota la CPU que gastan la API y ClickHouse. La sesión de prueba se borra al terminar.
"""

import argparse
import json
import secrets
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from load_gate import Cluster  # noqa: E402
from seed_read_data import EMAIL, experiment_id  # noqa: E402

PORT = 13011


def cpu_stat(cl, target, container):
    out = cl.kubectl("exec", target, "-c", container, "--", "cat", "/sys/fs/cgroup/cpu.stat")
    return {k: int(v) for k, v in (line.split() for line in out.splitlines())}


def usage(before, after, seconds):
    """Núcleos usados de media y % de periodos frenados por el límite de CPU."""
    periods = after.get("nr_periods", 0) - before.get("nr_periods", 0)
    throttled = after.get("nr_throttled", 0) - before.get("nr_throttled", 0)
    return {
        "cores": round((after["usage_usec"] - before["usage_usec"]) / 1e6 / seconds, 2),
        "throttled_pct": round(100 * throttled / periods) if periods else 0,
    }


def restarts(cl):
    """Reinicios del contenedor de ClickHouse: si suben durante un nivel, se ha caído (normalmente por memoria)."""
    return int(
        cl.kubectl(
            "get", "pod", "clickhouse-0", "-o",
            'jsonpath={.status.containerStatuses[?(@.name=="clickhouse")].restartCount}',
        )
    )


def run_level(cl, users, a, env):
    with tempfile.NamedTemporaryFile(suffix=".json") as summary:
        args = ["k6", "run", "--quiet", "--summary-export", summary.name]
        for k, v in {**env, "USERS": users, "DURATION": f"{a.duration}s", "REFRESH": a.refresh}.items():
            args += ["-e", f"{k}={v}"]
        targets = {"api": ("deploy/api", "api"), "clickhouse": ("clickhouse-0", "clickhouse")}
        before = {n: cpu_stat(cl, *t) for n, t in targets.items()}
        started = time.time()
        r = subprocess.run([*args, str(HERE / "read_load.js")], capture_output=True, text=True)
        elapsed = time.time() - started
        after = {n: cpu_stat(cl, *t) for n, t in targets.items()}
        if r.returncode != 0:
            sys.exit(f"FALLO de k6: {r.stderr[-2000:]}")
        m = json.loads(Path(summary.name).read_text())["metrics"]
    calls = {
        name.split("call:")[1].rstrip("}"): round(v["p(95)"])
        for name, v in m.items()
        if name.startswith("http_req_duration{call:") and v["p(95)"] > 0
    }
    return {
        "users": users,
        "requests_per_second": round(m["http_reqs"]["rate"], 1),
        "p50_ms": round(m["http_req_duration"]["med"]),
        "p95_ms": round(m["http_req_duration"]["p(95)"]),
        "error_pct": round(100 * m["http_req_failed"]["value"], 2),
        "p95_by_call_ms": dict(sorted(calls.items(), key=lambda c: -c[1])),
        **{n: usage(before[n], after[n], elapsed) for n in targets},
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--namespace", default="memtrace")
    ap.add_argument("--levels", default="1,2,4,6,8,10,25,50,100")
    ap.add_argument("--duration", type=int, default=150, help="segundos por nivel")
    ap.add_argument("--refresh", type=int, default=30, help="segundos entre refrescos del «En vivo»")
    ap.add_argument("--p95", type=int, default=500)
    ap.add_argument("--report", help="escribe el informe en JSON")
    a = ap.parse_args()

    cl = Cluster(a.namespace)
    experiment = experiment_id(cl)
    if not experiment:
        sys.exit("No hay datos de prueba: ejecuta antes `make load-seed`")
    session = secrets.token_urlsafe(32)
    cl.psql(f"""INSERT INTO sessions ("userId", expires, "sessionToken")
SELECT id, now() + interval '4 hours', '{session}' FROM users WHERE email = '{EMAIL}';""")
    env = {"BASE": f"http://127.0.0.1:{PORT}", "EXPERIMENT": experiment, "SESSION": session}
    results = []
    try:
        for users in [int(x) for x in a.levels.split(",")]:
            cl.forward("svc/api", PORT, 3001)  # túnel nuevo por nivel: uno saturado puede quedarse colgado
            try:
                crashed_before = restarts(cl)
                level = run_level(cl, users, a, env)
                level["clickhouse_restarted"] = restarts(cl) > crashed_before
            except SystemExit as e:  # el clúster deja de responder: es un resultado, no un fallo del script
                print(f"{users:>5} usuarios · el clúster dejó de responder ({e})")
                break
            cl.close()
            cl.forwards.clear()
            results.append(level)
            worst = ", ".join(f"{k} {v}" for k, v in list(level["p95_by_call_ms"].items())[:3])
            print(
                f"{users:>5} usuarios · {level['requests_per_second']:>6} req/s · p95 {level['p95_ms']:>5} ms · "
                f"errores {level['error_pct']} % · API {level['api']['cores']} núcleos ({level['api']['throttled_pct']} % frenada) · "
                f"ClickHouse {level['clickhouse']['cores']} núcleos · más lentas: {worst}"
                + (" · CLICKHOUSE SE HA REINICIADO" if level["clickhouse_restarted"] else ""),
                flush=True,
            )
            if a.report:
                Path(a.report).write_text(json.dumps(results, indent=2))
            if level["p95_ms"] > a.p95 or level["error_pct"] > 1 or level["clickhouse_restarted"]:
                break
    finally:
        cl.close()
        cl.psql(f"""DELETE FROM sessions WHERE "sessionToken" = '{session}';""")


if __name__ == "__main__":
    main()
