# ADR-090: Network Segmentation and Collector Access

* **Status**: Accepted — implemented (2026-10-10). Not verified on a cluster that enforces `NetworkPolicy`; pod hardening of the databases is still open
* **Date**: 2026-10-09
* **Deciders**: MemTrace Core Team
* **Parent**: [ADR-087](adr-087-multi-tenant-security-baseline.md)
* **Related**: [ADR-001](../infra/adr-001-otel-collector-clickhouse.md), [ADR-002](../infra/adr-002-local-kubernetes-k3d.md), [ADR-088](adr-088-strict-tenant-isolation-in-clickhouse.md), [ADR-089](adr-089-ingestion-identity-binding.md)

## Context and Problem Statement

The ingestion gateway of ADR-089 only protects tenants if it is the *only* way to write traces. In the manifests as they were:

- the OTel Collector listened on 4317 (gRPC) and 4318 (HTTP) with no authentication, and `make up` forwarded both ports to the developer's machine, so any pod, or anyone on the machine, could write traces for any tenant;
- there was no `NetworkPolicy`: ClickHouse and Postgres accepted connections from any pod;
- every component connected to ClickHouse as `default`, the administrator. The API's "read-only client" was only a setting sent by the client itself;
- the documented local flow (README, `make dev-data`, the SDK defaults) sent traces straight to the Collector. After ADR-088 those traces carry no experiment and nobody can read them.

## Decision Outcome

Three independent layers, so that losing one (for example a CNI that does not enforce policies) does not reopen the path.

### 1. The Collector only talks to the gateway, and proves it

- OTLP **HTTP only** (4318). gRPC is removed: it would bypass the API-key validation and the identity assignment of ADR-089.
- `bearertokenauth` on the receiver. The gateway presents a shared token (`INGEST_INTERNAL_TOKEN`, secret `ingest-internal`); anything else gets `401` from the Collector itself. This works with any CNI.
- `make up` and `make forward` no longer forward the Collector. Agents use `http://localhost:8080/api/v1/ingest` with an API key, `make dev-data` requires `MEMTRACE_API_KEY`, and the README and docs-site say so.

### 2. Default-deny network policies (`k8s/05-network-policies.yaml`)

Default deny for ingress and egress in the namespace, DNS for everyone, then only the flows of the architecture:

| From | To | Port |
|---|---|---|
| dashboard (and `ingress-nginx` if present) | api | 3001 |
| api | otel-collector | 4318 |
| otel-collector | clickhouse | 9000 |
| api, health-probe, backfill, model-pricing-sync, clickhouse-migrate | clickhouse | 8123, 9000 |
| api, health-probe, backfill, postgres-migrate | postgres | 5432 |
| api, health-probe, model-pricing-sync | Internet, **excluding the cluster's pod and service CIDRs** | any |

The API needs arbitrary outbound destinations (identity provider, Resend, GitHub, LLM judges, the chat of each registered agent) and Kubernetes cannot filter by hostname, so it is allowed everywhere except the cluster's own networks: a compromised API cannot pivot sideways. The `except` list uses kind's default CIDRs and must be adjusted elsewhere. The dashboard and docs have no egress to the stores. Job and CronJob pods now carry an `app` label so policies can select them.

### 3. Least-privilege ClickHouse users (created by the migration Job)

| User | Used by | Privileges |
|---|---|---|
| `api_reader` (`readonly = 2`, cannot lift it) | API reads, health probe | `SELECT` on `memtrace.*` |
| `api_writer` (ADR-045) | API evaluation writes | `INSERT` on five evaluation tables |
| `collector` | OTel Collector | `INSERT` on the trace tables, `SELECT(Timestamp, TraceId)` on `otel_traces`, plus the `CREATE` grants the 0.96 exporter needs at startup |
| `sync_worker` | model pricing and quality sync | Writes the two catalogs; `SELECT` and `ALTER UPDATE` on `otel_traces` to price spans that arrived before their model |
| `maintenance_worker` | dedupe, maintenance, backfill | Read, write and table DDL on `memtrace.*`, `SELECT` on `system.parts`; no users, no `SYSTEM` |
| `rollup_worker` | hourly overview totals | Reads spans, inserts `overview_hours` |

No job connects as `default`; only the migration Job, the server itself and the backup sidecar do (2026-12-23). One user per kind of work was chosen over one per job (fewer secrets to keep) and over `default`.

The collector's grants were found by running the real exporter and adding only what it asked for: it cannot read span content, alter or drop anything. The materialized view that feeds the trace index runs with the inserting user's rights in ClickHouse 23.8, which is why `SELECT(Timestamp, TraceId)` is needed. Passwords are development placeholders in `k8s/10-clickhouse-secret.yaml`, like the existing ones; a real secret manager remains the P1 item of ADR-087.

### 4. Pod hardening

API, dashboard, docs, Collector, health-probe and backfill drop all capabilities, forbid privilege escalation and run as non-root. The Collector also uses `seccompProfile: RuntimeDefault`.

ClickHouse (with its backup sidecar) and Postgres (2026-12-23) run as uid 101 and 70, with a read-only root filesystem, no capabilities and `RuntimeDefault` seccomp. An init container running as root, with only `CHOWN`, `DAC_OVERRIDE` and `FOWNER`, fixes the ownership of older volumes: some provisioners (kind's included) ignore `fsGroup`.

### 5. Encryption

The Helm chart refuses an Ingress without a TLS Secret unless `ingress.tls.allowInsecure` is set; nginx sends HSTS when `X-Forwarded-Proto` is `https`. Encryption at rest is left to the infrastructure (encrypted StorageClass and bucket): encrypting inside ClickHouse would add key management and would not cover Postgres. Traffic between pods is not encrypted.

## Verification

- **Real Collector 0.96.0 against ClickHouse 23.8** (the deployed versions), using the config rendered from the ConfigMap: no token → `401`, wrong token → `401`, right token → `200`; the span lands in `otel_traces` with `ExperimentId` filled from the resource attribute and in the trace index; port 4317 is closed; no errors in the Collector log while running as the `collector` user.
- The migration Job script was executed verbatim against ClickHouse 23.8: it creates exactly the three users and grants shown above.
- `tests/integration/least-privilege.test.ts`: `api_reader` runs every read the API makes and cannot insert, alter, drop, read `system.users` or lift `readonly`; `api_writer` cannot read or touch `otel_traces`; `collector` cannot read span content or write other tables.
- `tests/k8s-security.test.ts` (19 checks, mutation-tested): default deny exists, every workload is selected by a policy, only the API reaches the Collector and only on 4318, databases do not accept the dashboard or docs, Internet egress always excludes the cluster networks, no gRPC port anywhere, the API and the Collector read the token from the same secret, the users above.
- `make netpol-check` runs an unrelated pod against the Collector and reports whether the CNI enforced the policies.

## Not done / needs a cluster

- **The policies were never applied to a running cluster** (there is none in the environment where this was written). kind's default CNI may not enforce `NetworkPolicy`; run `make netpol-check` and, if it reports that the intruder pod reached the Collector, create the cluster without the default CNI and install Calico or Cilium. Until then layer 1 (the token) and layer 3 (database users) are what protect you.
- The Python jobs are not hardened beyond what they had.
- `kubectl port-forward` bypasses policies by design; it still reaches ClickHouse and Postgres for development.
- (Update 2026-10-17: ClickHouse is deployed at 24.3 since ADR-099; the Collector 0.96 exporter and the grants were re-checked on it.) ClickHouse is deployed at 23.8 while the migration Job image is 24.3; align them.

## Consequences

- **Positive**: a pod that is not the gateway cannot write traces even if the network is open; the API cannot modify or drop data; the Collector cannot read what it stores; the agent flow is a single authenticated path.
- **Negative**: the local flow changed: agents need an API key and `http/protobuf` through the gateway, the SDK defaults (gRPC to `localhost:4317`) no longer work against this platform, and `make dev-data` needs `MEMTRACE_API_KEY`. The policies must be maintained with each new component, and the Collector depends on a shared token that has to be rotated together with its secret.
