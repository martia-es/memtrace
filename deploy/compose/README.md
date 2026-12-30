# MemTrace demo with Docker Compose

A way to **try MemTrace on your machine without Kubernetes**. It is a demo, not an installation: for development use `make up` (Kubernetes with kind) and for production use the Helm chart in [`deploy/helm/`](../helm/). See [ADR-002](../../docs/adrs/infra/adr-002-local-kubernetes-k3d.md).

## Run it

You need Docker with Compose v2 (`docker compose`) and about 4 GB of free memory.

```bash
make demo
```

The first start builds three images (API, ingest, dashboard) and takes a few minutes; later starts take about a minute. When it finishes, open **http://localhost:8080** and click **Try the demo**: there is no Google or Microsoft login here, you enter as a seeded demo user.

To send traces, use the demo API key (fixed and public: this demo listens only on `127.0.0.1` and holds no real data):

```bash
pip install -e sdk/python
export MEMTRACE_API_KEY=mtk_demo_memtrace_local_only
make dev-data
```

Or in your own agent, with `service_name="asistente-soporte"` (the ingest gateway only accepts the experiment's service name): `MEMTRACE_OTLP_ENDPOINT=http://localhost:8080/api/v1/ingest`, `MEMTRACE_OTLP_PROTOCOL=http/protobuf` and `MEMTRACE_OTLP_HEADERS="authorization=Bearer mtk_demo_memtrace_local_only"`.

## Check that personal data is not stored

With the demo running (and `pip install -e sdk/python`), run `make demo-pii`: a fake customer sends `cliente.falso@example.com` in a prompt, in a tool result and in an error, and the command searches ClickHouse, Postgres and Kafka for it.
**Pass** is the three cases shown as masked (`****`), `0` raw matches in the three stores, `PASA` and exit code 0; anything else prints `FALLA` and exits with an error.

## Commands

| Command | What it does |
|---|---|
| `make demo` | Starts everything |
| `make demo-pii` | PII test with a fake customer (add the same `DEMO_PORT` you used) |
| `make demo-down` | Stops it and keeps the data |
| `make demo-reset` | Stops it and **deletes** the data |

If port 8080 is taken: `make demo DEMO_PORT=8090`.

## What runs

The same pipeline as Kubernetes: agent → `ingest` → Collector → Kafka → Collector → ClickHouse, plus Postgres (identity), the API and the dashboard.

| File | What it is |
|---|---|
| `docker-compose.yml` | The services. Names match the Kubernetes ones |
| `generated/` | Collector configs, migration scripts and the Kafka topic script. **Generated from `k8s/`**, do not edit |
| `sync.py` | Generates `generated/` (needs PyYAML). Run it after changing `k8s/`; CI runs `sync.py --check` and fails if it is out of date |
| `seed.sql` | Demo user, organization, experiment and API key |

## What it is not

- **Not for production.** Passwords are the development ones and the API key is public.
- **The demo login is not a feature of MemTrace.** It exists only because this Compose file sets `MEMTRACE_DEMO_LOGIN=1`. Kubernetes and Helm never set it, and without it the endpoint answers 404.
- Only what the pipeline needs: no scheduled jobs (price sync, retention, alerts, backups) and no docs site.
