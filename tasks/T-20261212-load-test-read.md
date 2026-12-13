---
id: T-20261212-load-test-read
status: in_progress
phase: Scalability (phase 1)
files:
  - load-testing/
  - Makefile
approved_by: Marta
approved_on: 2026-12-12
fingerprint: ed2ceffbe674
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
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
The result says: users one API copy holds, p95 per call, what saturates first, and copies needed for 20,000.

## Decisions
- Reads only; trace ingestion (10,000/s) is a later task (clarification 1).
- Lives in `load-testing/`, next to the existing ingest gate (recorded assumption).

## Acceptance criteria
- [ ] `make load-seed` creates 1,000,000 traces in the test project without touching other projects' data
- [ ] `make load-read` runs the ramp and prints p95 per call, error rate and the user level where p95 passes 500 ms
- [ ] `load-testing/READ-RESULTS.md` records the measured numbers, the bottleneck and the estimate for 20,000 users
- [ ] `make load-clean` leaves no test data, user or session behind

## Assumptions
- [ ] The test signs in with a fake user and a session inserted only in the local Postgres
- [ ] Traces are spread over the last 30 days, a few spans each, inserted directly into ClickHouse
- [ ] k6 runs on the same laptop, so the numbers are a floor, not a production measurement
- [ ] This task measures only; any fix it reveals gets its own task

## Next step
2026-12-13, after the overview fixes: p95 passes 500 ms at 4 users, queueing on the 3-query limit per API copy (load-testing/READ-RESULTS.md). Decide whether to raise it (own task) and measure again.
The 1M test traces are still loaded in the local cluster (`make load-clean`).

## History
