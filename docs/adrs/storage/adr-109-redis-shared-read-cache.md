# ADR-109: Redis as a Shared Read Cache for the Dashboard Queries

* **Status**: Accepted — cache and single-flight implemented (2026-12-18); live feed (SSE) pending in the same task
* **Date**: 2026-12-18
* **Deciders**: MemTrace Core Team
* **Related**: [ADR-106](adr-106-hourly-totals-for-overview-and-errors.md), [ADR-088](../cybersecurity/adr-088-strict-tenant-isolation-in-clickhouse.md), [ADR-090](../cybersecurity/adr-090-network-segmentation-and-collector-access.md)

## Context

Every dashboard tab polls the API (every 5 s by default) and each poll becomes ClickHouse queries. With 100 people of one
company looking at the same project, ClickHouse computed the same answer 100 times: the read load test (1,000,000 traces)
gave p95 = 4718 ms at 100 users, with each API copy waiting for one of its 3 query slots. Raising the slots only moved the
problem to ClickHouse memory. The people see the same figures, so the work should be done once.

## Decision

* The API keeps a **shared result cache in Redis**, behind the `QueryCache` port (`src/application/ports/`). Cached: overview,
  errors, step kinds, trace list and conversation list.
* Key: `experiment + service + version + query name + hash(filters and range)`. The experiment comes from the
  tenant scope built by the server (ADR-088), never from the request, so a result is never served to another experiment.
* **TTL by range**: 5 s up to 1 h, 15 s up to 24 h, 60 s beyond (closed hours do not change, ADR-106).
* **Live ranges are snapped** backwards to the TTL window, so everyone looking at "last hour" asks for the same range and
  shares a key. Past custom ranges are not touched.
* **Version per experiment** (`mt:ver:<experiment>`): bumping it leaves every older key unreachable in every API copy at once.
  The live feed (same task, phase B) bumps it when new spans arrive.
* **Single-flight per API copy**: while a query is being computed, identical requests wait for it instead of starting another.
* **Fail open**: Redis has no disk, a 250 ms command timeout and no offline queue. If it does not answer, the API computes
  against ClickHouse as before and logs a warning (at most one per minute).
* Deployment: one Redis pod without persistence in Kustomize and in the chart (`redis.external.host` replaces it with an
  external one). Only the API can reach it (NetworkPolicy). Without `REDIS_URL` the API uses a per-copy memory cache.

## Alternatives

* **Per-pod memory cache only**: no new component, but with N copies ClickHouse still computes each query N times per TTL, and
  a version bump cannot reach the other copies.
* **Caching in the dashboard or a CDN**: results depend on the person's permissions; a shared edge cache risks mixing tenants.
* **Redis Stack / a graph or document store**: discarded earlier for Mem (roadmap); here only plain Redis, as a disposable cache.
* **Distributed lock instead of per-copy single-flight**: fewer queries in theory, but a lock that outlives a crashed pod
  stalls everyone. With N copies ClickHouse runs a query at most N times per TTL, which is enough.

## Consequences

* A new component in `k8s/` and `deploy/helm/` (they must match: `scripts/check-helm-parity.py`).
* Figures can be up to one TTL old (5 s on the shortest range). The live feed removes most of that delay by bumping the version.
* Redis holds query results of many organizations in one process, separated only by key prefix. It is not exposed outside the
  namespace and holds nothing that is not already in ClickHouse; it must not be used to store anything else.
* The API does not export cache metrics yet (it has no metrics endpoint); failures show up only in the log.
