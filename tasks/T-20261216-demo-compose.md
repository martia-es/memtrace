---
id: T-20261216-demo-compose
status: done
phase: Adopción (primera impresión del repo)
review: human
files:
  - deploy/compose/
  - Makefile
  - api/src/app/api/v1/demo/
  - api/src/application/demo/
  - api/src/application/ports/demo-session-repository.ts
  - api/src/adapters/outbound/postgres/postgres-demo-session-repository.ts
  - api/src/domain/demo.ts
  - api/src/dependency-container.ts
  - api/tests/
  - dashboard/src/ui/pages/LoginPage.vue
  - dashboard/src/adapters/outbound/browser-auth.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/tests/
  - docs/backlog.md
  - docs/adrs/infra/adr-002-local-kubernetes-k3d.md
  - docs/adrs/identity/adr-013-identity-postgres-and-oauth-rbac.md
  - docs/adrs/README.md
  - docs-site/
  - README.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 707dcb4bee47
sessions: 019a98bc-3cdb-4d27-905b-c6356aad09b8
accepted_by: Marta
accepted_on: 2026-12-16
---
# Docker Compose demo: try MemTrace without Kubernetes

## Request
"Y falta lo de kubernetes no?" (the entry friction in the launch kit: "hoy necesita Kubernetes (kind/k3d localmente), aún no hay demo de un comando"). Marta chose a "Demo con Docker Compose" to attack it first.

## Clarifications
- Q: Which friction to attack first | A: A Docker Compose demo (not only better docs) | by: Marta
- Q: Scope vs ADR-002 (which dropped Compose for Kubernetes) | A: Demo only; k8s/Helm stay the official way; extend ADR-002 to record it | by: Marta
- Q: How does someone log in to the demo (today only Google/Microsoft) | A: A seeded demo user, only in Compose, behind `MEMTRACE_DEMO_LOGIN=1`; never active in k8s/Helm | by: Marta
- Q: Which pieces does the Compose have | A: The full pipeline like k8s: ClickHouse, Postgres, Kafka, both Collectors, ingest, API, dashboard | by: Marta
- Q: Where do the files live and how is it launched | A: `deploy/compose/` and `make demo` / `make demo-down` | by: Marta

## Target shape
```
deploy/compose/
├── docker-compose.yml     # clickhouse, postgres, kafka (+ topic), 2 collectors, ingest, api, dashboard, seed
├── sync.py                # generates ./generated from the k8s/ manifests (`--check` fails if out of date)
├── generated/             # Collector configs, migration scripts and Kafka topic script, taken from k8s/ (not edited by hand)
├── seed.sql               # demo user, org, experiment and a fixed demo API key
└── README.md              # what it is, what it is not (not for production), ports, how to stop
```

Commands:
```bash
make demo        # docker compose -f deploy/compose/docker-compose.yml up -d --build, waits for health, prints the URL
make demo-down   # stops it (add -v to delete data: make demo-reset)
```
Ports are bound to `127.0.0.1` only (dashboard 8080, API 3001).

Demo login: `POST /api/v1/demo/login` exists only when `MEMTRACE_DEMO_LOGIN=1`; it creates a database session for the seeded demo user (same mechanism the load gate already uses) and sets the session cookie. `LoginPage.vue` shows a "Try the demo" button only when the API says demo login is on (`GET /api/v1/demo/login` returns `{ enabled }`). Without the variable the route answers 404 and the page is unchanged.

Docs: extend ADR-002 (Compose demo is allowed, k8s/Helm stay official) and ADR-013 (demo login is a deliberate, opt-in exception to federated-only login); update the ADR table; README quickstart gets a "Try it without Kubernetes" block; `docs-site/` gets a short page for it.

## Decisions
- Demo user gets the `technical` profile in one org and one experiment so every screen is reachable (recorded assumption).
- The demo API key is fixed and public in `seed.sql`; that is acceptable only because the stack listens on localhost and the demo has no real data. The README says so.
- Reuse the existing Dockerfiles (`api` runtime and `ingest` targets, `dashboard`) and the existing SQL migrations; no new images.
- The Collector configs, migration scripts and topic script are not copied by hand: `sync.py` extracts them from the k8s manifests, and `make demo` runs it first, so the demo cannot drift at run time. Wiring `sync.py --check` into CI is a follow-up (`docs/backlog.md`).
- API code follows the existing hexagonal layout: port in `application/ports`, Postgres adapter in `adapters/outbound/postgres`, service in `application/demo`, constants in `domain/demo.ts`, route only calls the service; the service is only built when `MEMTRACE_DEMO_LOGIN=1`.
- The dashboard button needs the new i18n keys (es and en) and a small call in `browser-auth.ts`.

## Acceptance criteria
- [x] `make demo` on a machine with only Docker starts all containers healthy and prints the dashboard URL | evidence: `make demo` exit 0 after a full build; 9 containers up/healthy, one-shot ones exited 0; printed "MemTrace demo ready: http://localhost:8080". Tested with Docker CLI over Podman (6 GB VM) with the kind cluster stopped
- [x] "Try the demo" logs in to the dashboard without Google or Microsoft | evidence: via the proxy on :8080, GET /api/v1/demo/login -> {"enabled":true}; POST -> 200 + HttpOnly session cookie; GET /api/v1/me with that cookie -> demo@memtrace.local. The button click itself is covered by a component test (3 tests) but was NOT clicked in a real browser (Chrome extension not connected): Marta to confirm
- [x] `make dev-data` (or the SDK snippet) with the demo API key shows traces in the dashboard | evidence: with MEMTRACE_API_KEY=mtk_demo_memtrace_local_only, GET /experiments/{id}/metrics/overview returned traces 6, spans 30, conversations 3 (full pipeline ingest -> Collector -> Kafka -> Collector -> ClickHouse). First attempt got 403 (service.name mismatch); fixed in seed.sql
- [x] With `MEMTRACE_DEMO_LOGIN` unset, `POST /api/v1/demo/login` answers 404 (API test) and the k8s/Helm manifests contain no reference to it | evidence: api/tests/http/demo-login-routes.test.ts (off -> 404, no cookie, no session; getDemoLogin null unless exactly "1"); `grep -rn MEMTRACE_DEMO_LOGIN k8s deploy/helm kustomization.yaml` -> 0 matches
- [x] `make demo-down` stops everything; `make demo-reset` also deletes the data | evidence: after `make demo-down` 0 memtrace-demo containers; `make demo-reset` removed the postgres volume and the next start re-seeded the new demo experiment
- [x] ADR-002, ADR-013 and the ADR table are updated; `python3 scripts/check-md-links.py` passes | evidence: amendments appended to both ADRs (45 and 68 lines), table rows updated; "OK: 204 Markdown files, no broken relative links"
- [x] `npm test` and `npm run typecheck` pass in `api/` and `dashboard/` | evidence: api tests 1411 passed; dashboard typecheck clean and all dashboard tests passed. api typecheck shows 2 errors in report-chart-image.ts (modules @resvg/resvg-js and echarts not installed in the main checkout's node_modules that I linked), not in files of this task

## Assumptions
- [x] The demo user, org and experiment names are plain examples ("Demo"); the experiment's service name is `asistente-soporte`, the one the bundled example agent uses, because the ingest gateway rejects other service names (ADR-085) | confirmed: Marta 2026-12-16
- [x] First start takes a few minutes (images build); the README says so instead of promising seconds | confirmed: Marta 2026-12-16
- [x] Docker Compose v2 (`docker compose`) is required; Podman users use `podman compose` at their own risk | confirmed: Marta 2026-12-16
- [x] I stopped Marta's kind cluster with `make down` (her choice) to free memory for the test, and brought it back with `make up` afterwards | confirmed: Marta 2026-12-16

## Risks
- **Security boundary**: a login that skips OIDC. Mitigation: off by default, only enabled in the Compose file, ports on localhost, test proving 404 when off, and a check that k8s/Helm never set the variable. Needs Marta's review of the API change.
- **Drift**: the Collector configs and scripts come from k8s/ through `sync.py`, regenerated by `make demo`; the CI check is a follow-up in `docs/backlog.md`. The Compose file itself (images, env) still mirrors k8s by hand.
- **Maintenance cost**: a third way to run the stack. Accepted by Marta for the adoption benefit.

## Next step
Built and tested end to end. Person validates (browser click on "Try the demo"), `/confirm`, `/accept` and merge.

## History
