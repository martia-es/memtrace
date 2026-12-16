# ADR-002: Local Kubernetes with k3d as the Runtime (Replaces Docker Compose)

* **Status**: Accepted
* **Date**: 2026-09-26
* **Deciders**: MemTrace Core Team
* **Supersedes**: the "Docker Compose" runtime stated in `docs/roadmap.md` (overview and Phase 1 deliverables), which has been updated accordingly.

## Context and Problem Statement

The roadmap originally assumed a Dockerized stack run with Docker Compose. The team decided to run MemTrace on Kubernetes from the start, so local development mirrors declarative, cloud-native deployments. A concrete local distribution had to be chosen (k3d, Kind or Minikube).

## Decision Outcome

- Runtime: **Kubernetes**, in a dedicated namespace `memtrace`.
- Local distribution: **k3d** (k3s in Docker).
- Manifests live in `k8s/`, applied with `kubectl apply -f k8s/`.
- All Services are `ClusterIP`. Only the OTel Collector is reachable from the host, through `kubectl port-forward`. ClickHouse is never exposed outside the cluster (only the query API may access it).

### Why k3d

| Option | Notes |
|---|---|
| k3d | Lightweight, fast startup, bundled `local-path` StorageClass (needed for PVCs, ADR-005) |
| Kind | Good for CI, but no default dynamic storage provisioner without extra setup |
| Minikube | Heavier; VM/driver variability across machines |

## Consequences

- **Positive**: environment close to production; declarative resources; PVC-backed persistence works out of the box.
- **Negative**:
  - Higher setup and memory cost than Compose; developers need Docker, k3d and kubectl.
  - The roadmap deliverable "Docker Compose with the 5 pieces" becomes "Kubernetes manifests for the 5 pieces".
  - Development secrets (ClickHouse password) are plain manifests for local use only.

## Amendment (2026-12-16): an optional Docker Compose demo

Kubernetes stays the only supported way to **develop** (`make up`, Kustomize in `k8s/`) and to **install** (Helm in `deploy/helm/`). This ADR is not reversed.

What changes: a **demo** can run on plain Docker Compose (`deploy/compose/`, `make demo`) so that someone who only wants to look at MemTrace does not need `kind` and `kubectl` first. The adoption cost of requiring Kubernetes for a first look was higher than the cost of keeping a third way to run the stack.

- **Scope**: the full pipeline (ClickHouse, Postgres, Kafka, both Collectors, ingest, API, dashboard) with development passwords, bound to `127.0.0.1`. No scheduled jobs, no docs site. Not for production and not a supported install.
- **No drift by construction**: the Collector configs, the migration scripts and the Kafka topic script are generated from `k8s/` by `deploy/compose/sync.py` (`--check` fails if they are stale), and `make demo` regenerates them first. Service names in the Compose file match the Kubernetes ones.
- **Login**: the demo uses a seeded demo user instead of Google/Microsoft, behind `MEMTRACE_DEMO_LOGIN=1`, which only the Compose file sets (see the amendment to [ADR-013](../identity/adr-013-identity-postgres-and-oauth-rbac.md)).
- **Alternatives considered**: (1) better documentation of the Kubernetes path only, which does not remove the need for `kind` and `kubectl`; (2) a lighter Compose without Kafka and with a single Collector, which would be a different architecture from the real one (ADR-098) and two configurations to keep.
- **Cost accepted**: a third place to keep in step with `k8s/` and Helm. The Compose file (images, environment) is still mirrored by hand; wiring `sync.py --check` into CI is in `docs/backlog.md`.
