"""Comprueba si una lección arregla el patrón: repite las conversaciones que fallaron con y sin la lección y las vuelve a juzgar.

  python replay.py run   [--pattern-intent "Seguimiento contexto" --signal no_tool]   -> manda cada conversación a los dos asistentes
  python replay.py score                                                              -> exporta las trazas, juzga y compara

El control (mismo prompt de siempre, puerto 8101) separa lo que arregla la lección de lo que cambia solo por el azar del modelo.
Los asistentes se arrancan con replay_app.py (ver su docstring). Sesiones: rep-ctrl-NNN y rep-lesson-NNN.
"""
import argparse
import json
import subprocess
import sys
import time
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

import build_graph
import judge

HERE = Path(__file__).parent
PORTS = {"ctrl": 8101, "lesson": 8102}


def failing_conversations(intent: str, signal: str) -> list[list[str]]:
    eps = json.loads((HERE / "out" / "graph.json").read_text())["episodes"]
    sessions = {e["session"] for e in eps if e["intent"] == intent and signal in e["signals"] and e["verdict"] == "bad"}
    by = defaultdict(list)
    for e in eps:
        if e["session"] in sessions:
            by[e["session"]].append(e)
    return [[e["text"] for e in sorted(v, key=lambda e: e["turn"])] for _, v in sorted(by.items())]


def post(port: int, session: str, message: str) -> dict:
    req = urllib.request.Request(f"http://localhost:{port}/api/chat", json.dumps({"message": message, "session_id": session}).encode(),
                                 {"content-type": "application/json"})
    for wait in (0, 60, 120):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # límite de tokens por minuto del proveedor, casi siempre
            err = str(e)
    return {"error": err}


def run(intent: str, signal: str, pause: float) -> None:
    convs = failing_conversations(intent, signal)
    print(f"{len(convs)} conversaciones, {sum(map(len, convs))} mensajes por variante")
    errors = 0
    for i, conv in enumerate(convs):
        for t, msg in enumerate(conv):
            for variant, port in PORTS.items():  # alternadas, para que el límite del proveedor pese igual en las dos
                if "reply" not in post(port, f"rep-{variant}-{i:03d}", msg):
                    errors += 1
                    print(f"  ERROR en rep-{variant}-{i:03d} turno {t}", flush=True)
                time.sleep(pause)
        print(f"{i + 1}/{len(convs)} (errores hasta ahora: {errors})", flush=True)


def score() -> None:
    subprocess.run([sys.executable, "export_traces.py", "--prefix", "rep-", "--out", "replay_spans.jsonl"], check=True, cwd=HERE)
    eps, _ = build_graph.load(HERE / "data" / "replay_spans.jsonl")
    build_graph.signals(eps)
    judge.judge(eps)
    rows = {}
    for variant in PORTS:
        mine = [e for e in eps if e["session"].startswith(f"rep-{variant}-")]
        follow = [e for e in mine if e["turn"] > 0]  # los seguimientos son los turnos después del primero
        c = Counter(e["verdict"] for e in follow)
        rows[variant] = {"seguimientos": len(follow), "sin_herramienta": sum("no_tool" in e["signals"] for e in follow),
                         **{v: c.get(v, 0) for v in ("ok", "partial", "bad", "unsure", "blocked")}}
        print(variant, rows[variant])
    (HERE / "out" / "replay.json").write_text(json.dumps({"variants": rows, "episodes": [
        {k: e[k] for k in ("session", "turn", "text", "reply", "signals", "verdict", "reason", "judges")} for e in eps]}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "score"])
    ap.add_argument("--pattern-intent", default="Seguimiento contexto")
    ap.add_argument("--signal", default="no_tool")
    ap.add_argument("--pause", type=float, default=10)
    a = ap.parse_args()
    run(a.pattern_intent, a.signal, a.pause) if a.cmd == "run" else score()
