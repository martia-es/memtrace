# 🧠⚡ MemTrace

> **An integrated observability and learning platform for AI agents.**

[![PyPI](https://img.shields.io/pypi/v/memtrace-ai)](https://pypi.org/project/memtrace-ai/)
[![npm](https://img.shields.io/npm/v/@memtrace-ai/sdk)](https://www.npmjs.com/package/@memtrace-ai/sdk)
[![License: MIT](https://img.shields.io/github/license/martia-es/memtrace)](LICENSE)
[![Python SDK CI](https://github.com/martia-es/memtrace/actions/workflows/sdk-python-ci.yml/badge.svg)](https://github.com/martia-es/memtrace/actions/workflows/sdk-python-ci.yml)
[![TypeScript SDK CI](https://github.com/martia-es/memtrace/actions/workflows/sdk-typescript-ci.yml/badge.svg)](https://github.com/martia-es/memtrace/actions/workflows/sdk-typescript-ci.yml)
[![Load gate](https://github.com/martia-es/memtrace/actions/workflows/load-gate.yml/badge.svg)](https://github.com/martia-es/memtrace/actions/workflows/load-gate.yml)
[![Helm chart](https://github.com/martia-es/memtrace/actions/workflows/helm-chart.yml/badge.svg)](https://github.com/martia-es/memtrace/actions/workflows/helm-chart.yml)

![MemTrace dashboard: overview, conversations and trace timeline](docs/images/demo.gif)

## 🎯 The problem

When an agent does something odd in production, you need to answer: *what exactly did it do, with what data, and who approved it?*

MemTrace is open-source infrastructure that you run yourself. It captures each agent's execution trace over OpenTelemetry (LLM calls, tools, latencies, costs), masks personal data on the way in, stores it in your own infrastructure and gives every organization and experiment its own access control.

* **Trace (observability):** columnar capture and storage of execution traces under the OpenTelemetry standard.
* **Mem (learning), experimental:** proposes lessons from the traces that people review and approve before they reach the agent. It is early: expect changes.

## ⚡ Try the SDK

```bash
pip install memtrace-ai
```

```python
from memtrace import init_tracer, trace_step

init_tracer(service_name="my-agent")

@trace_step(name="search", step_type="tool")
def search(q: str) -> str: ...
```

For TypeScript use `@memtrace-ai/sdk`. Details in [`sdk/python/README.md`](sdk/python/README.md) and [`sdk/typescript/README.md`](sdk/typescript/README.md). The SDK sends traces to a MemTrace server: the quickstart below starts one on your machine.

---

## 🚀 Quickstart

> **Just want to look around, without Kubernetes?** Run `make demo` (Docker with Compose v2 and about 4 GB of free memory) and open http://localhost:8080. The first start builds the images and takes a few minutes. It is a demo, not an install: see [`deploy/compose/README.md`](deploy/compose/README.md).

### Prerequisites
Make sure you have installed:
* **Podman** (or Docker Desktop)
* **`kind`** (Kubernetes in Docker/Podman)
* **`kubectl`**

### 1. Start the container engine
If you use Podman on macOS:
```bash
podman machine start
```

### 2. Bring the project up (1 command)
Run the following command at the project root:

```bash
make up
```

✨ **This single command:**
1. Checks for and creates the Kubernetes cluster (`memtrace-cluster`).
2. Builds the API and dashboard images and loads them into the cluster.
3. Deploys all resources and applies the database migrations.
4. Waits until ClickHouse, the Collector, the API and the dashboard are 100% available.
5. **Automatically forwards the ports to your local machine.**

When it finishes, open the dashboard at **http://localhost:8080**.

---

## 📊 Interfaces and Services

Once `make up` has run, you have direct access to:

* 📊 **Dashboard:** [http://localhost:8080](http://localhost:8080) (nginx serves the app and forwards `/api` to the API)
* 🔌 **Query API:** `http://localhost:3001` (used by the SDK and the `examples/` through `MEMTRACE_API_URL`)
* 📖 **Public documentation:** [http://localhost:8081](http://localhost:8081) (`docs-site/`)
* 🌐 **ClickHouse Web UI (Play):** [http://localhost:8123/play](http://localhost:8123/play)
  * **User:** `default`
  * **Password:** `memtrace-dev-only`
  * **Database:** `memtrace`
* 📡 **OTLP/HTTP ingest endpoint:** `http://localhost:8080/api/v1/ingest` (with an API key; the Collector is no longer exposed outside the cluster)
* 📈 **Grafana and Prometheus (optional):** `make monitoring` → [http://localhost:3000](http://localhost:3000) (ingest pipeline health; guide in `docs-site/platform/operations.md`)

### Try it with traces

```bash
pip install -e sdk/python   # once: the Python SDK
export MEMTRACE_API_KEY=mtk_...   # Admin → experiment → API keys
make dev-data               # simulated agent that sends traces to the ingest gateway
```

Your own agent points at the gateway (`MEMTRACE_OTLP_ENDPOINT=http://localhost:8080/api/v1/ingest`, `MEMTRACE_OTLP_PROTOCOL=http/protobuf`) and sends its API key in `MEMTRACE_OTLP_HEADERS`; see [`sdk/python/README.md`](sdk/python/README.md). Traces that arrive without going through the gateway have no experiment and nobody can see them. The dashboard refreshes by itself (every 5 s by default).

### See your code changes

If you change API or dashboard code:

```bash
make images     # rebuilds the images, loads them into the cluster and restarts the pods (1-2 min)
# the dashboard port-forward pointed at the previous pod: redo it
pkill -f "kubectl port-forward svc/dashboard"; kubectl port-forward svc/dashboard 8080:8080 -n memtrace &
```

Then reload http://localhost:8080 with a hard refresh (Ctrl/Cmd+Shift+R). If the code does not compile, `make images` fails and the cluster keeps running the previous version.

To iterate faster on the dashboard without rebuilding images: `kubectl port-forward svc/api 3001:3001 -n memtrace &` and, in `dashboard/`, `npm install && npm run dev` (http://localhost:5173, proxied to the cluster's API).

Details in [`api/README.md`](api/README.md) and [`dashboard/README.md`](dashboard/README.md).

---

## 🛠️ `Makefile` Commands

The project includes an interactive `Makefile` to manage the lifecycle easily:

| Command | Description |
| :--- | :--- |
| **`make up`** | Brings the whole environment up in 1 step (cluster, deployment, migrations, ports and the weather assistant at http://localhost:8000, which is relaunched to re-read `.env`). |
| **`make rag`** | Starts the FAQ RAG assistant (second example agent, [`rag_assistant/`](rag_assistant/README.md)) at http://localhost:8001. `make up` already launches it in the background (`make rag-restart` re-reads `.env`). |
| **`make weather-stop`** | Stops the weather assistant launched in the background (`make down` also stops it). |
| **`make status`** | Shows the state of the Pods, PVCs (volumes) and migration Jobs. |
| **`make query`** | Runs a test query on ClickHouse showing the recorded traces and spans. |
| **`make forward`** | Restarts port forwarding in the foreground if needed. |
| **`make logs`** | Shows the OpenTelemetry Collector logs in real time. |
| **`make migrate`** | Re-runs the database migrations manually. |
| **`make dashboard`** / **`make api`** | Rebuild and deploy only the dashboard or only the API (faster than `make images`). |
| **`make images`** | Rebuilds the API and dashboard images, loads them into the cluster and restarts their pods. |
| **`make prune`** | Deletes the old images left by rebuilds (tens of GB on the kind node). It runs by itself after `make images`, `api`, `dashboard`, `ingest` and `up`; `python3 scripts/prune-kind-images.py --dry-run` shows what it would delete. |
| **`make dev-data`** | Generates sample traces with a simulated agent. |
| **`make docs`** | Documentation site in development mode with hot reload (http://localhost:5174). `make up` already serves it at http://localhost:8081. |
| **`make down`** | Stops the cluster, keeping all stored data. |
| **`make reset`** | **Deletes** the Kubernetes cluster and its data volumes entirely. |

---

## 🏗️ System Architecture (Phase 1 + 1.5)

The environment runs entirely on your machine, on **Kubernetes** (`kind` / `k3d`) with containers (**Podman** or **Docker**):

```mermaid
graph LR
    Agent["🤖 AI Agent<br/>(OpenTelemetry SDK)"] -->|OTLP/HTTP + API key| Gateway["🚪 ingest service<br/>(:3002, ADR-089, ADR-098)"]
    Gateway -->|validate API key| Postgres
    Gateway -->|OTLP/HTTP + internal token| Collector["📡 Ingress Collector<br/>(masks PII)"]
    Collector -->|publishes, acks=all| Kafka["📨 Apache Kafka<br/>(durable buffer, ADR-098)"]
    Kafka -->|group read| Writer["📡 Writer Collector"]
    Writer -->|inserts| ClickHouse["🗄️ ClickHouse DB<br/>(Columnar Store - Traces)"]
    MigrateCH["⚙️ Migrations Job<br/>(clickhouse-migrate)"] -->|Versioned SQL schema| ClickHouse
    User["👤 Developer"] -->|OIDC login Google/Microsoft| API["🔌 Query API<br/>(Next.js + Auth.js)"]
    API -->|Traces / Spans| ClickHouse
    API -->|Users, Orgs, Experiments, RBAC| Postgres["🐘 PostgreSQL<br/>(Identity Store)"]
    MigratePG["⚙️ Migrations Job<br/>(postgres-migrate)"] -->|Versioned SQL schema| Postgres
    User -->|Browser :8080| Dashboard["📊 Dashboard<br/>(Vue 3)"]
    Dashboard -->|HTTP/JSON| API
    User -->|Play UI :8123| ClickHouse
```

### Main Components:
* **OpenTelemetry Collector (ingress):** Receives traces only over OTLP/HTTP (`4318`) and only from the `ingest` service, which validates the API key and sets the experiment (ADR-089, ADR-090). It masks personal data and publishes the traces to Kafka, keeping no state of its own.
* **Apache Kafka:** the durable buffer between the two Collectors (ADR-098). If ClickHouse goes down, the traces wait there.
* **OpenTelemetry Collector (writer):** reads from Kafka and writes to ClickHouse; you can run several.
* **ClickHouse Server:** Columnar database optimized for high-performance trace analytics.
* **ClickHouse Migrations Job:** Declarative orchestrator that applies versioned SQL migrations (`migrations/clickhouse/*.sql`).
* **PostgreSQL:** Transactional identity store (users, organizations, experiments, memberships and sessions), separate from ClickHouse — see [ADR-013](docs/adrs/identity/adr-013-identity-postgres-and-oauth-rbac.md).
* **Postgres Migrations Job:** Applies versioned SQL migrations of the identity schema (`migrations/postgres/*.sql`).
* **Query API:** Next.js + Auth.js; the only access point to ClickHouse and PostgreSQL. It handles OIDC login (Google/Microsoft) and 2-level RBAC authorization (organization/experiment).
* **Kustomize & Kubernetes:** Declarative infrastructure definition in [`k8s/`](k8s/) and [`kustomization.yaml`](kustomization.yaml).

### Identity Data Model (PostgreSQL)

Transactional store separate from ClickHouse, with referential integrity (see [ADR-013](docs/adrs/identity/adr-013-identity-postgres-and-oauth-rbac.md)):

* **`users` / `accounts` / `sessions` / `verification_token`:** standard Auth.js adapter tables (federated login, no passwords of our own).
* **`organizations`:** multi-tenant isolation unit; groups any number of experiments.
* **`experiments`:** trace/dashboard view of an instrumented agent (maps to OTel's `service.name`); belongs to exactly one organization.
* **`org_memberships`:** `org_admin` role over an organization — implicit admin of all its experiments.
* **`experiment_memberships`:** `admin` or `member` role over a specific experiment.

2-level RBAC with no global role: a user can act on an experiment if they are `org_admin` of its organization, or have a direct membership on that experiment.

---

## 📂 Repository Structure

```text
MemTrace/
├── k8s/                        # Kubernetes manifests (Namespace, StatefulSet, Deployment, Services)
│   ├── 00-namespace.yaml
│   ├── 10-clickhouse-secret.yaml
│   ├── 20-clickhouse.yaml
│   ├── 30-clickhouse-migrations.yaml
│   ├── 40-otel-collector.yaml  # Ingress Collector (ingest → Kafka)
│   ├── 42-kafka.yaml           # Apache Kafka (KRaft) and its topic Job (43)
│   ├── 44-otel-collector-writer.yaml # Writer Collector (Kafka → ClickHouse)
│   ├── 50-api.yaml             # Query API (Deployment + Service)
│   ├── 60-dashboard.yaml       # Dashboard served by nginx (Deployment + Service)
│   ├── 70-docs.yaml            # Public documentation site (nginx)
│   ├── 80-topic-extraction.yaml # Response topics CronJob (ADR-022)
│   └── config/                 # ClickHouse configuration (ConfigMap generated by kustomize)
├── sdk/python/                 # Python SDK (memtrace-ai package on PyPI; import memtrace): decorators + LangChain integration, exports OTLP
├── api/                        # Query API (Next.js + TypeScript): the only access to ClickHouse
├── dashboard/                  # Dashboard (Vite + Vue 3 + Quasar): consumes only the API
├── analytics/topic_extraction/ # Topics worker (BERTopic, no LLM): enriches traces asynchronously (ADR-022)
├── docs-site/                  # Public site docs.memtraces.ai (VitePress): library + platform; independent of the dashboard
├── examples/                   # Examples of instrumented agents
├── migrations/                 # Versioned SQL migrations
│   ├── clickhouse/              # Traces schema (columnar)
│   │   └── 001_init_traces.sql
│   └── postgres/                # Identity schema (transactional)
│       └── 001_init_identity.sql
├── docs/                       # Technical documentation (index in docs/README.md)
│   ├── roadmap.md              # Vision and phases
│   ├── backlog.md              # The single list of pending work
│   ├── ui-conventions.md       # Dashboard conventions
│   ├── adrs/                   # Architecture Decision Records (architecture decisions only)
│   └── archive/                # Historical documents
├── kustomization.yaml          # Kustomize configuration
├── Makefile                    # Development task automation
└── README.md                   # Main documentation
```

---

## 👥 Adding a new user

1. The person opens the dashboard ([http://localhost:8080](http://localhost:8080)) and signs in with Google or Microsoft (OIDC via Auth.js). There is no password sign-up: the first login creates their account automatically.
2. **If they do not belong to any organization yet**, any authenticated user can create one and becomes its first `org_admin`.
3. **To add someone to an existing organization or experiment**, an `org_admin` (or an experiment `admin`) invites them by email, even before that person has ever signed in:

   ```bash
   # Invite as org_admin of an organization
   curl -X POST http://localhost:3001/api/v1/organizations/{organizationId}/members \
     -H "Content-Type: application/json" \
     -d '{"email": "new.person@company.com"}'

   # Invite as admin/member of a specific experiment
   curl -X POST http://localhost:3001/api/v1/experiments/{experimentId}/members \
     -H "Content-Type: application/json" \
     -d '{"email": "new.person@company.com", "role": "member"}'
   ```

   If the invited person already has an account, the role is assigned immediately (`201`). If not, it stays as a pending invitation (`202`) and an email is sent asking them to sign in; the role is applied automatically on their first login.

   Emails are sent with [Resend](https://resend.com/), configured with `RESEND_API_KEY` and `EMAIL_FROM` in `.env`. Without those variables the invitation is recorded but no email is sent (only a warning is logged) — fine locally, but you must set them to invite someone who will not read the logs.

## 🤖 Adding a new agent

Each instrumented agent sends traces to the Collector, authenticating with an API key tied to a specific experiment.

1. An experiment `admin` or `org_admin` generates the key:

   ```bash
   curl -X POST http://localhost:3001/api/v1/experiments/{experimentId}/api-keys
   # -> 201 { "id": "...", "keyPrefix": "mtk_Ab3xY9", "plaintext": "mtk_Ab3xY9...", ... }
   ```

   The `plaintext` value is returned only this once — save it, it cannot be recovered later (only its hash is stored).

2. The agent must send that key as an `Authorization: Bearer <key>` header on every OTLP/HTTP request. The Python SDK does not yet have a dedicated option for this: pass it through the standard OTLP headers variable:

   ```bash
   export MEMTRACE_OTLP_HEADERS="authorization=Bearer mtk_Ab3xY9..."
   ```

   *(Pending: add a first-class `api_key` parameter to the SDK instead of relying on this workaround.)*

3. The API validates the key against the identity store before forwarding the trace to the Collector; an invalid or revoked key is rejected with 401. The gateway replaces `service.name` and `memtrace.experiment_id` with those of the key's experiment (ADR-089).

---

## ✅ Changes to the repo: always with the `task` skill

Before modifying any file with Claude Code you must use the `task` skill. Hooks block edits if there is no approved task that includes that file.

1. **Define the scope** in `docs/roadmap.md`. With `/backlog <phase>` the assistant creates the cards for that phase.
2. **Or ask for a change** (`/task <what you want>`). It creates `tasks/T-YYYYMMDD-name.md` with the request, the files and the acceptance criteria.
3. **Approval:** the `reviewer` subagent, or you with `/approve <id>`.
4. **The assistant builds and verifies**, noting the evidence for each criterion.
5. **Acceptance:** the `reviewer`, or you with `/accept <id>`. With `/reject <id> reason` you can always send it back, even if it is already done.

States: `definition` → `in_progress` → `verification` → `done`. The board is in `tasks/KANBAN.md` (generated, do not edit). Sensitive tasks can only be signed by a person. Details in [the skill](.claude/skills/task/SKILL.md).

---

## 📚 Additional Documentation

* 🤝 [**Contributing**](CONTRIBUTING.md) — How to help: good first issues, the `task` skill (mandatory), tests and pull requests.
* 🗂️ [**Documentation index**](docs/README.md) — Which document to look at for each thing.
* 🗺️ [**Project Roadmap**](docs/roadmap.md) — Full vision and development phases.
* 📜 [**ADRs (Architecture Decision Records)**](docs/adrs/README.md) — Architecture decisions only.
