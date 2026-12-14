---
id: T-20261214-ingest-two-replicas
status: done
phase: Scalability (phase 1)
depends_on: T-20261214-load-test-ingest
review: human
files:
  - load-testing/
  - Makefile
  - k8s/55-ingest.yaml
  - k8s/autoscaling/10-hpa.yaml
  - deploy/helm/memtrace/
  - docs-site/platform/operations.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 4b5964607122
sessions: ae5076dc-5ae1-4450-82a6-7590e4cf1482
accepted_by: Marta
accepted_on: 2026-12-14
---
# Ingest with 1 copy against 2: measure, and keep 2 if it is better

## Request
"Pues creo que mas copias escala mas que subir la CPU no?" → "¿Creo la tarea para probar 1 frente a 2 copias de `ingest` desde 1.000 trazas/s?" → "si".

## Clarifications
- Q: If 2 copies go better, what do we do? | A: Medir y dejar 2 copias: change Kustomize and Helm so 2 copies are deployed | by: Marta
- Q: How many times do we repeat each level? | A: 2 veces: levels 1,000, 2,000 and 4,000 with 1 and 2 copies, up to 1 hour | by: Marta
- Q: Both hold 1,000 traces/s; at 2,000 one copy restarts and rejects thousands of requests, two do not crash but the level is not held. Change the rule and keep 2 copies in Kustomize, Helm, autoscaling and the guide? | A: si | by: Marta

## Target shape
```
make load-ingest COPIES=1     # levels 1000,2000,4000, each one twice
make load-ingest COPIES=2
```
| copies | traces/s | run | lost | failed requests | delay | ingest CPU per copy | ClickHouse CPU | restarts | held |

Deployment change (2 copies are kept):
```
k8s/55-ingest.yaml, deploy/helm/.../55-ingest.yaml     replicas: 1  ->  2
k8s/autoscaling/10-hpa.yaml, values.yaml               ingest minReplicas: 1  ->  2
Makefile autoscaling-down                              leaves ingest at 2
docs-site/platform/operations.md                       says ingest runs 2 copies
```

## Decisions
- Keep 2 copies: the held ceiling is the same (1,000), but at 2,000 `ingest` stops restarting and rejecting requests (clarification 3, replaces the earlier "only if better" rule).
- CPU per copy stays at 500m, so only the number of copies changes.
- A level that fails both runs ends the ramp for that number of copies.
- With 2 copies the per-project request limit (600/min) is counted per copy (ADR-092), so the effective limit can double.

## Acceptance criteria
- [x] Both configurations are measured and `load-testing/INGEST-RESULTS.md` has the comparison and what saturates first | evidence: 1 and 2 copies at 1,000 and 2,000 traces/s, twice each; neither held 2,000, so 4,000 was not run
- [x] Both copies receive traffic in the 2-copy runs | evidence: mb_received_per_copy [392, 391], [783, 783]
- [x] Kustomize and Helm deploy 2 `ingest` copies (autoscaling minimum 2) and `python3 scripts/check-helm-parity.py` passes | evidence: PR #59 check "Chart matches Kustomize" pass
- [x] After the run no test data is left, and the cluster has the copies the repo says | evidence: 0 load-gate experiments and spans, 0 pending mutations; deploy/ingest has 2 ready copies

## Assumptions
- [x] k6 sends to one `kubectl port-forward` per copy, in turns, instead of one to the service | confirmed: Marta 2026-12-14
- [x] Same load as before: JSON, batches of 100 traces, 5 minutes per level, on the laptop | confirmed: Marta 2026-12-14
- [x] Traces are deleted after each run, and the first 1-copy batch is discarded because the whole node stalled | confirmed: Marta 2026-12-14
- [x] `make autoscaling-down` now leaves ingest at 2 copies, and the autoscaling minimum is 2 in the chart too | confirmed: Marta 2026-12-14

## Next step
Waiting for Marta: confirm the assumptions, accept, and approve the merge of PR #59.

## History
