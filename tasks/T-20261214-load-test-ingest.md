---
id: T-20261214-load-test-ingest
status: done
phase: Scalability (phase 1)
depends_on: T-20261212-load-test-read
files:
  - load-testing/
  - Makefile
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 93b1f0d1bd1f
sessions: ae5076dc-5ae1-4450-82a6-7590e4cf1482
accepted_by: Marta
accepted_on: 2026-12-14
---
# Ingest load test: how many traces per second this cluster takes

## Request
"Quiero hacer la 1 y la 2 [...] pruebas de carga"; after closing the read test, on moving to ingestion: "hazlo!".
Target from the scalability proposal: 10,000 traces/s.

## Clarifications
- Q: What do we want out of the test? | A: El techo de mi portátil: subir la carga poco a poco hasta que algo falle | by: Marta
- Q: What does each fake trace look like? | A: Como un agente real: 5 spans (agente, 2 búsquedas, 1 llamada a LLM con textos cortos, 1 validación) | by: Marta
- Q: What generates the load? | A: k6, como la de lectura | by: Marta
- Q: When does a load level count as held? | A: Sin pérdidas y al día: 0 spans perdidos y todo visible en ClickHouse en menos de 1 minuto, durante 5 minutos | by: Marta

## Target shape
```
load-testing/
  ingest_load.js      k6 scenario: OTLP/HTTP traces of 5 spans to the ingest service
  run_ingest.py       creates a test project and API key, ramps traces/s, counts spans in ClickHouse, cleans up
  INGEST-RESULTS.md   table per level and the first bottleneck
```
```
make load-ingest      # ramps until a level is not held, prints the table, deletes its own data
```
| traces/s | spans sent | lost | delay until visible | ingest / collectors / Kafka / ClickHouse CPU and memory | held |

## Decisions
- Ceiling of one laptop, not a proof of 10,000/s (clarification 1); no estimate by extrapolation.
- Measures only; any fix gets its own task (same rule as the read test).
- Reuses the cluster helpers of `load_gate.py` (recorded assumption).

## Acceptance criteria
- [x] `make load-ingest` ramps the levels and prints, per level, traces/s, spans lost, delay and resource use | evidence: `make load-ingest` ran 100, 250, 500, 1000 and 2000 traces/s, one JSON line per level
- [x] `load-testing/INGEST-RESULTS.md` records the highest level held for 5 minutes and what saturates first | evidence: 1,000 traces/s held; ingest CPU limit (500m) reached in the second 2,000 run
- [x] After the run no test project, key or trace is left, and ingest settings are as before | evidence: 0 load-gate organizations, users, experiments and spans, 0 pending mutations; ingest env has no INGEST_RATE_LIMIT_PER_MINUTE

## Assumptions
- [x] The test raises `INGEST_RATE_LIMIT_PER_MINUTE` (600 by default) on the local ingest deployment and restores it at the end | confirmed: Marta 2026-12-14
- [x] Each request carries a batch of traces, as an SDK does, not one request per trace | confirmed: Marta 2026-12-14
- [x] One ingest and one Collector copy, as deployed by `make up` | confirmed: Marta 2026-12-14
- [x] k6 runs on the same laptop, so the numbers are a floor | confirmed: Marta 2026-12-14
- [x] k6 sends OTLP as JSON (the SDKs send protobuf) and reaches ingest through `kubectl port-forward` | confirmed: Marta 2026-12-14
- [x] A level also counts as not held if a request fails, k6 cannot send at the asked rate or a container restarts | confirmed: Marta 2026-12-14
- [x] After the first run, k6 reserves 300 virtual users instead of 50 and the ramp was repeated from 2,000 | confirmed: Marta 2026-12-14

## Next step
Waiting for Marta: confirm the assumptions and accept. Raising the ingest CPU limit is a separate task.

## History
