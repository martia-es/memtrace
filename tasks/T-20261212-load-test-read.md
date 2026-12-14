---
id: T-20261212-load-test-read
status: done
phase: Scalability (phase 1)
files:
  - load-testing/
  - Makefile
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 6b636f000719
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
accepted_by: Marta
accepted_on: 2026-12-14
---
# Read load test: how many dashboard users one API copy can serve

## Request
"Quiero hacer la 1 y la 2. Primero alerts-evaluate y luego volvemos a las pruebas de carga" · "ok, vamos a por las pruebas de carga".
Targets from the scalability proposal: 20,000 concurrent users, 95 % of responses under 500 ms, live refresh every 30 s.

## Clarifications
- Q: What do we test in this first task? | A: Solo la lectura | by: Marta
- Q: With how much data? | A: 1 millón de trazas falsas, en un proyecto de pruebas aparte | by: Marta
- Q: How do the simulated people behave? | A: Como un usuario real | by: Marta
- Q: Which tool? | A: k6 | by: Marta
- Q: Only up to 50 users were measured and the local cluster cannot go further; close this task with that, without the 20,000 estimate, and move to ingestion? | A: hazlo! | by: Marta

## Target shape
```
load-testing/
  seed_read_data.py     1M fake traces in a separate "load test" project (and removes them)
  read_load.js          k6 scenario: open overview, look at traces, live refresh every 30 s
  run-read.sh           creates the test session, runs k6, collects API/ClickHouse CPU
  READ-RESULTS.md       measured result and estimate for 20,000 users
```
```
brew install k6
make load-seed      # creates the test data
make load-read      # ramps users until the p95 goes over 500 ms
make load-clean     # deletes test data, user and session
```
The result says: what was measured (up to 50 users), p95, what saturates first, and why there is no estimate for 20,000.

## Decisions
- Reads only; trace ingestion (10,000/s) is a later task (clarification 1).
- Lives in `load-testing/`, next to the existing ingest gate (recorded assumption).

## Acceptance criteria
- [x] `make load-seed` creates 1,000,000 traces in the test project without touching other projects' data | evidence: seed left 1,000,000 traces / 4,000,000 spans for load-test-read; the other 722 traces / 5546 spans were the same before and after the cleanup
- [x] `make load-read` runs the ramp and prints p95 per call, error rate and the user level where p95 passes 500 ms | evidence: run_read.py output recorded in READ-RESULTS.md (2026-12-13: p95 passes 500 ms at 4 users with limit 3)
- [x] `load-testing/READ-RESULTS.md` records the measured numbers, the bottleneck and why there is no estimate for 20,000 users | evidence: READ-RESULTS.md, sections 2026-12-12 to 'Cierre (2026-12-14)'
- [x] `make load-clean` leaves no test data, user or session behind | evidence: make load-clean; 0 test traces, 0 rows in overview_hours, overview_dirty_hours and conversation_time_range, 0 test org/user/session in Postgres

## Assumptions
- [x] The test signs in with a fake user and a session inserted only in the local Postgres | confirmed: Marta 2026-12-14
- [x] Traces are spread over the last 30 days, a few spans each, inserted directly into ClickHouse | confirmed: Marta 2026-12-14
- [x] k6 runs on the same laptop, so the numbers are a floor, not a production measurement | confirmed: Marta 2026-12-14
- [x] This task measures only; any fix it reveals gets its own task | confirmed: Marta 2026-12-14

## Next step
Waiting for Marta: confirm the assumptions, accept, and approve the merge of test/load-read into main.

## History
