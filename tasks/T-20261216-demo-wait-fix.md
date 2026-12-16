---
id: T-20261216-demo-wait-fix
status: done
phase: Adopción (primera impresión del repo)
depends_on: T-20261216-demo-compose
files:
  - deploy/compose/docker-compose.yml
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 9b608a8c5f3d
sessions: 019a98bc-3cdb-4d27-905b-c6356aad09b8
accepted_by: Marta
accepted_on: 2026-12-16
---
# Fix `make demo` reporting an error when the one-shot `dedupe` service finishes

## Request
"okay, no lo levantes con make up ahora, levantalo con make demo!" — `make demo` ended with `exit status 1` although the stack was up and the dashboard answered 200.

## Clarifications
- Q: How to fix the `make demo` error caused by the one-shot `dedupe` service | A: The dashboard waits for dedupe (`service_completed_successfully`), not removing `--wait` | by: Marta
- Q: After testing, leave the demo running or stop it | A: Leave it running at http://localhost:8080 so Marta can try the "Try the demo" button | by: Marta

## Target shape
Cause: `docker compose up --wait` fails with "container memtrace-demo-dedupe-1 exited (0)" because `dedupe` is a one-shot service that nothing depends on. In the first runs it was still retrying when `--wait` looked, this time it had already finished.

Fix: make the `dashboard` service depend on it, which is also correct (traffic only starts after the table is deduplicated):

```yaml
dashboard:
  depends_on:
    api: { condition: service_healthy }
    ingest: { condition: service_started }
    dedupe: { condition: service_completed_successfully }
```
Compose does not treat a service that others wait for with `service_completed_successfully` as failed when it exits 0 (same as `kafka-topics` and the migrations).

## Decisions
- Fix in the Compose file, not in the Makefile: dropping `--wait` would hide real failures.

## Acceptance criteria
- [x] `make demo` exits 0 when starting from stopped containers (and from no containers), and the dashboard answers 200 | evidence: run 1 from the previous containers and run 3 after `make demo-reset` (no containers or data) both exit 0; dashboard 200 and GET /api/v1/demo/login -> {"enabled":true}
- [x] `make demo` run twice in a row also exits 0 | evidence: run 1 then run 2 back to back, both exit 0

## Assumptions
- none

## Next step
Built and tested. Person validates, `/accept` and merge.

## History
