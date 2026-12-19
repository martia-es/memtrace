#!/usr/bin/env python3
"""Importa datasets públicos de trazas de agentes (Hugging Face) en el ClickHouse local de MemTrace.

Solo para pruebas en local: cada dataset va a su propia organización, con un experimento por benchmark.

  python3 scripts/import_agent_traces.py --owner-email tu@correo                      # los tres datasets
  python3 scripts/import_agent_traces.py --owner-email tu@correo --dataset smoltrace --limit 50
  python3 scripts/import_agent_traces.py --clean                                       # borra solo lo importado

Hace falta `kubectl` apuntando al clúster (`make up`) y `pyarrow` (`pip install pyarrow`). El dueño de las organizaciones
(`--owner-email`) debe existir ya en el Postgres local. Los spans se escriben directo en `memtrace.otel_traces`
(como `load-testing/seed_read_data.py`); las fechas se mueven a los últimos días para que se vean y el TTL no las borre.
"""

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.request
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "load-testing"))

WINDOW_DAYS = 29
MARGIN_NS = 2 * 3600 * 10**9  # la última ejecución empieza dos horas antes de «ahora»
SCOPE = "memtrace-import"
HF_PARQUET = "https://datasets-server.huggingface.co/parquet?dataset={repo}"

# slug -> (repo en Hugging Face, nombre de la organización, adaptador)
DATASETS = {
    "exgentic-v2": ("Exgentic/agent-llm-traces-v2", "Exgentic v2 (dataset público)"),
    "exgentic-v1": ("Exgentic/agent-llm-traces", "Exgentic v1 (dataset público)"),
    "smoltrace": (
        "kshitijthakkar/smoltrace-traces-20251203_181439",
        "smoltrace (dataset público)",
    ),
}


@dataclass
class Span:
    span_id: str
    parent_id: str
    name: str
    kind: str
    start_ns: int
    end_ns: int
    status: str  # STATUS_CODE_OK | STATUS_CODE_ERROR | STATUS_CODE_UNSET
    message: str
    attrs: dict
    res: dict


@dataclass
class Run:
    key: str  # id de la ejecución en el dataset
    benchmark: str
    spans: list
    meta: dict = field(default_factory=dict)


# ---------------------------------------------------------------- conversión de valores


def to_ns(value):
    """Fecha ISO (con o sin zona) o entero en nanosegundos → nanosegundos desde 1970."""
    if isinstance(value, (int, float)):
        return int(value)
    dt = datetime.fromisoformat(str(value))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return int(dt.timestamp()) * 10**9 + dt.microsecond * 1000


def fmt_ts(ns):
    """Nanosegundos → `YYYY-MM-DD hh:mm:ss.nnnnnnnnn` (UTC), lo que espera DateTime64(9)."""
    secs, nanos = divmod(ns, 10**9)
    return (
        datetime.fromtimestamp(secs, UTC).strftime("%Y-%m-%d %H:%M:%S")
        + f".{nanos:09d}"
    )


def as_attrs(d):
    """Atributos de span: solo texto; lo nulo se descarta y listas/objetos van como JSON."""
    out = {}
    for k, v in (d or {}).items():
        if v is None:
            continue
        out[k] = v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)
    return out


def status_of(code):
    if isinstance(code, str):
        code = {"OK": 1, "ERROR": 2}.get(code.upper().replace("STATUS_CODE_", ""), 0)
    return {1: "STATUS_CODE_OK", 2: "STATUS_CODE_ERROR"}.get(
        code or 0, "STATUS_CODE_UNSET"
    )


def kind_of(kind):
    kind = kind or "INTERNAL"
    return kind if kind.startswith("SPAN_KIND_") else f"SPAN_KIND_{kind.upper()}"


def hex_id(value):
    return (value or "").lower().removeprefix("0x")


def slug(text):
    return re.sub(r"[^a-zA-Z0-9_.-]+", "-", text).strip("-").lower() or "unknown"


# ---------------------------------------------------------------- adaptadores de cada dataset


def exgentic_run(row):
    spans = []
    for s in row["spans"] or []:
        st = s.get("status") or {}
        spans.append(
            Span(
                span_id=s["span_id"],
                parent_id=s.get("parent_span_id") or "",
                name=s["name"],
                kind=kind_of(s.get("kind")),
                start_ns=to_ns(s["start_time"]),
                end_ns=to_ns(s["end_time"]),
                status=status_of(st.get("code")),
                message=st.get("message") or "",
                attrs=as_attrs(s.get("attributes")),
                res=as_attrs(s.get("resource_attributes")),
            )
        )
    meta = {
        k: row[k]
        for k in (
            "harness",
            "benchmark_subset",
            "score",
            "success",
            "status",
            "agent_cost",
            "steps",
            "models",
        )
        if row.get(k) is not None
    }
    return Run(
        key=row["session_id"], benchmark=row["benchmark"], spans=spans, meta=meta
    )


def smoltrace_run(row):
    spans = []
    for s in row["spans"] or []:
        attrs = as_attrs(s.get("attributes"))
        kind = attrs.get("openinference.span.kind", "")
        if kind == "LLM":
            attrs.setdefault("gen_ai.operation.name", "chat")
            for src, dst in (
                ("llm.token_count.prompt", "input"),
                ("llm.token_count.completion", "output"),
            ):
                if attrs.get(src, "0") != "0":
                    attrs.setdefault(f"gen_ai.usage.{dst}_tokens", attrs[src])
        st = s.get("status") or {}
        spans.append(
            Span(
                span_id=hex_id(s["span_id"]),
                parent_id=hex_id(s.get("parent_span_id")),
                name=s["name"],
                kind=kind_of(s.get("kind")),
                start_ns=to_ns(s["start_time"]),
                end_ns=to_ns(s["end_time"]),
                status=status_of(st.get("code")),
                message=st.get("description") or "",
                attrs=attrs,
                res={},
            )
        )
    return Run(
        key=row["trace_id"],
        benchmark="smoltrace-eval",
        spans=spans,
        meta={"run_id": row.get("run_id")},
    )


ADAPTERS = {
    "exgentic-v2": exgentic_run,
    "exgentic-v1": exgentic_run,
    "smoltrace": smoltrace_run,
}


# ---------------------------------------------------------------- de ejecución a filas de otel_traces


STEP_TYPES = {"chat": "llm", "execute_tool": "tool", "invoke_agent": "agent"}
OPENINFERENCE = {"LLM": "llm", "TOOL": "tool", "AGENT": "agent", "CHAIN": "agent"}


def step_type(span):
    op = span.attrs.get("gen_ai.operation.name", "")
    return STEP_TYPES.get(op) or OPENINFERENCE.get(
        span.attrs.get("openinference.span.kind", "")
    )


def with_root(run):
    """Devuelve los spans con una única raíz. Si el dataset no la trae (solo llamadas al modelo) se crea una que cubre
    toda la ejecución y lleva el resultado de la ejecución; los spans sueltos pasan a colgar de ella."""
    ids = {s.span_id for s in run.spans}
    orphans = [s for s in run.spans if s.parent_id not in ids]
    if len([s for s in orphans if not s.parent_id]) == 1 and len(orphans) == 1:
        return run.spans
    missing = Counter(s.parent_id for s in orphans if s.parent_id)
    root_id = (
        missing.most_common(1)[0][0]
        if missing
        else hashlib.md5(f"{run.key}:root".encode()).hexdigest()[:16]
    )
    meta = {f"dataset.{k}": v for k, v in run.meta.items()}
    text = " · ".join(str(x) for x in (run.benchmark, run.meta.get("harness")) if x)
    outcome = ", ".join(
        f"{k} {run.meta[k]}" for k in ("status", "score") if k in run.meta
    )
    attrs = as_attrs(meta) | {
        "memtrace.step_type": "agent",
        "gen_ai.operation.name": "invoke_agent",
        "memtrace.input": json.dumps(text),
        "memtrace.output": json.dumps(outcome or "sin resultado"),
    }
    root = Span(
        span_id=root_id,
        parent_id="",
        name=f"invoke_agent {run.meta.get('harness') or run.benchmark}",
        kind="SPAN_KIND_INTERNAL",
        start_ns=min(s.start_ns for s in run.spans),
        end_ns=max(s.end_ns for s in run.spans),
        status="STATUS_CODE_UNSET",
        message="",
        attrs=attrs,
        res={},
    )
    for s in orphans:
        s.parent_id = root_id
    return [root, *run.spans]


def span_rows(run, dataset, service, experiment_id, offset_ns):
    """Filas JSON de `memtrace.otel_traces` de una ejecución, con las fechas movidas `offset_ns`."""
    trace_id = hashlib.md5(f"{dataset}:{run.key}".encode()).hexdigest()
    rows = []
    for s in with_root(run):
        attrs = dict(s.attrs, **{"gen_ai.conversation.id": run.key})
        if (kind := step_type(s)) and "memtrace.step_type" not in attrs:
            attrs["memtrace.step_type"] = kind
        rows.append(
            {
                "Timestamp": fmt_ts(s.start_ns + offset_ns),
                "TraceId": trace_id,
                "SpanId": s.span_id,
                "ParentSpanId": s.parent_id,
                "SpanName": s.name,
                "SpanKind": s.kind,
                "ServiceName": service,
                "ResourceAttributes": s.res
                | {"service.name": service, "memtrace.experiment_id": experiment_id},
                "ScopeName": SCOPE,
                "SpanAttributes": attrs,
                "Duration": max(s.end_ns - s.start_ns, 0),
                "StatusCode": s.status,
                "StatusMessage": s.message,
            }
        )
    return rows


def run_bounds(run):
    return min(s.start_ns for s in run.spans), max(s.end_ns for s in run.spans)


def placement(starts, now_ns, window_days=WINDOW_DAYS):
    """Función `inicio original → desplazamiento` que lleva las ejecuciones a los últimos `window_days` días.
    Conserva el orden y, dentro de cada ejecución, las duraciones; si el rango original es más largo que la ventana,
    reparte los inicios en proporción."""
    lo, hi = min(starts), max(starts)
    window = window_days * 86400 * 10**9 - MARGIN_NS
    latest = now_ns - MARGIN_NS
    if hi - lo <= window:
        return lambda start: latest - hi
    scale = window / (hi - lo)
    return lambda start: round(latest - window + (start - lo) * scale) - start


# ---------------------------------------------------------------- descarga y lectura de los parquet


def download(repo, cache):
    """Descarga (una vez) los parquet del dataset y devuelve las rutas, en orden."""
    with urllib.request.urlopen(HF_PARQUET.format(repo=repo), timeout=60) as r:
        files = json.load(r)["parquet_files"]
    paths = []
    for f in sorted(files, key=lambda f: f["url"]):
        path = cache / repo.replace("/", "__") / f["url"].rsplit("/", 1)[-1]
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            print(f"  descargando {path.name} ({f['size'] // 2**20} MB)…", flush=True)
            urllib.request.urlretrieve(f["url"], str(path) + ".part")
            Path(str(path) + ".part").rename(path)
        paths.append(path)
    return paths


def read_runs(repo, dataset, cache, limit):
    try:
        import pyarrow.parquet as pq
    except ImportError:
        sys.exit("Falta pyarrow: `pip install pyarrow`")
    adapt, count = ADAPTERS[dataset], 0
    for path in download(repo, cache):
        for batch in pq.ParquetFile(path).iter_batches(batch_size=5):
            for row in batch.to_pylist():
                if limit and count >= limit:
                    return
                if row.get("spans"):
                    yield adapt(row)
                    count += 1


# ---------------------------------------------------------------- Postgres y ClickHouse


def q(text):
    return "'" + str(text).replace("'", "''") + "'"


def create_org(cl, name, owner_email, benchmarks, prefix):
    """Organización con su dueño `org_admin` y un experimento por benchmark. Devuelve {benchmark: (experiment_id, service)}."""
    owner = cl.psql(f"SELECT id FROM users WHERE email = {q(owner_email)};")
    if not owner:
        sys.exit(
            f"No hay ningún usuario con el correo {owner_email} en el Postgres local"
        )
    org = cl.psql(
        f"INSERT INTO organizations (name) VALUES ({q(name)}) RETURNING id;"
    ).splitlines()[0]
    cl.psql(
        f"INSERT INTO org_memberships (organization_id, user_id, role) VALUES ('{org}', '{owner}', 'org_admin');"
    )
    out = {}
    for b in sorted(benchmarks):
        service = f"{prefix}-{slug(b)}"
        exp = cl.psql(
            f"INSERT INTO experiments (organization_id, name, service_name) VALUES ('{org}', {q(b)}, {q(service)}) RETURNING id;"
        ).splitlines()[0]
        cl.psql(
            f"INSERT INTO experiment_memberships (experiment_id, user_id, role) VALUES ('{exp}', '{owner}', 'technical');"
        )
        out[b] = (exp, service)
    return out


def org_exists(cl, name):
    return bool(cl.psql(f"SELECT 1 FROM organizations WHERE name = {q(name)};"))


class Writer:
    """Inserta filas en `memtrace.otel_traces` por lotes pequeños y con pausa (el ClickHouse local tiene tope de memoria)."""

    def __init__(self, cl, batch_mb, pause):
        self.cl, self.limit, self.pause = cl, batch_mb * 2**20, pause
        self.password = None
        self.lines, self.size, self.total = [], 0, 0

    def add(self, rows):
        for row in rows:
            line = json.dumps(row, ensure_ascii=False)
            self.lines.append(line)
            self.size += len(line)
        if self.size >= self.limit:
            self.flush()

    def flush(self):
        if not self.lines:
            return
        import base64

        if self.password is None:
            raw = self.cl.kubectl(
                "get",
                "secret",
                "clickhouse-credentials",
                "-o",
                "jsonpath={.data.password}",
            )
            self.password = base64.b64decode(raw).decode()
        cols = (
            "Timestamp, TraceId, SpanId, ParentSpanId, SpanName, SpanKind, ServiceName, ResourceAttributes, ScopeName, "
            "SpanAttributes, Duration, StatusCode, StatusMessage"
        )
        self.cl.kubectl(
            "exec", "-i", "clickhouse-0", "-c", "clickhouse", "--", "clickhouse-client", "--password", self.password,
            "--query", f"INSERT INTO memtrace.otel_traces ({cols}) FORMAT JSONEachRow",
            input_text="\n".join(self.lines),
        )  # fmt: skip
        self.total += len(self.lines)
        print(f"    {self.total:,} spans escritos", flush=True)
        self.lines, self.size = [], 0
        time.sleep(self.pause)


def import_dataset(cl, dataset, args):
    repo, org_name = DATASETS[dataset]
    print(f"== {org_name} ({repo})", flush=True)
    if org_exists(cl, org_name):
        print(
            "  ya existe esa organización: ejecuta antes `--clean` si quieres volver a importar"
        )
        return
    # primera pasada: solo cuenta ejecuciones, benchmarks y su fecha de inicio (para repartirlas en el tiempo)
    starts, benchmarks = [], set()
    for run in read_runs(repo, dataset, args.cache_dir, args.limit):
        starts.append(run_bounds(run)[0])
        benchmarks.add(run.benchmark)
    if not starts:
        print("  sin ejecuciones")
        return
    print(
        f"  {len(starts):,} ejecuciones, {len(benchmarks)} benchmarks: {', '.join(sorted(benchmarks))}",
        flush=True,
    )
    experiments = create_org(
        cl, org_name, args.owner_email, benchmarks, f"pub-{dataset}"
    )
    shift = placement(starts, time.time_ns())
    writer = Writer(cl, args.batch_mb, args.pause)
    for run in read_runs(repo, dataset, args.cache_dir, args.limit):
        experiment_id, service = experiments[run.benchmark]
        writer.add(
            span_rows(run, dataset, service, experiment_id, shift(run_bounds(run)[0]))
        )
    writer.flush()
    print(f"  listo: {writer.total:,} spans en «{org_name}»", flush=True)


def clean(cl):
    names = ", ".join(q(name) for _, name in DATASETS.values())
    services = cl.psql(
        "SELECT e.service_name FROM experiments e JOIN organizations o ON o.id = e.organization_id "
        f"WHERE o.name IN ({names});"
    ).split()
    if services:
        in_list = ", ".join(q(s) for s in services)
        # los totales y rangos derivados van antes que los spans: se localizan a partir de ellos
        for table in (
            "otel_traces_trace_id_ts",
            "conversation_time_range",
            "otel_traces",
            "overview_dirty_hours",
            "overview_hours",
        ):
            where = (
                f"TraceId IN (SELECT TraceId FROM memtrace.otel_traces WHERE ServiceName IN ({in_list}))"
                if table == "otel_traces_trace_id_ts"
                else f"ServiceName IN ({in_list})"
            )
            cl.clickhouse(
                f"ALTER TABLE memtrace.{table} DELETE WHERE {where} SETTINGS mutations_sync = 1"
            )
    cl.psql(f"DELETE FROM organizations WHERE name IN ({names});")
    print(f"Limpio: {len(services)} experimentos importados y sus trazas eliminados")


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--namespace", default="memtrace")
    ap.add_argument(
        "--owner-email",
        help="usuario (ya existente) que será org_admin de las organizaciones",
    )
    ap.add_argument(
        "--dataset",
        action="append",
        choices=sorted(DATASETS),
        help="por defecto, los tres",
    )
    ap.add_argument(
        "--limit", type=int, default=0, help="ejecuciones por dataset (0 = todas)"
    )
    ap.add_argument(
        "--cache-dir",
        type=Path,
        default=Path.home() / ".cache" / "memtrace-agent-traces",
    )
    ap.add_argument("--batch-mb", type=int, default=16, help="tamaño de cada inserción")
    ap.add_argument(
        "--pause", type=float, default=2.0, help="segundos de pausa entre inserciones"
    )
    ap.add_argument(
        "--clean",
        action="store_true",
        help="borra organizaciones, experimentos y trazas importados",
    )
    args = ap.parse_args()

    from load_gate import Cluster

    cl = Cluster(args.namespace)
    if args.clean:
        return clean(cl)
    if not args.owner_email or not re.fullmatch(r"[^@\s']+@[^@\s']+", args.owner_email):
        sys.exit("Indica un correo válido con --owner-email")
    for dataset in args.dataset or list(DATASETS):
        import_dataset(cl, dataset, args)


if __name__ == "__main__":
    main()
