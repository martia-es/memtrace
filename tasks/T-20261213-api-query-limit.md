---
id: T-20261213-api-query-limit
status: done
phase: Scalability (phase 1)
depends_on: T-20261213-overview-totals
review: human
files:
  - k8s/50-api.yaml
  - deploy/helm/memtrace/
  - load-testing/
approved_by: Marta
approved_on: 2026-12-13
fingerprint: 84e8c327c413
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
accepted_by: Marta
accepted_on: 2026-12-14
---
# Raise the limit of parallel ClickHouse queries per API copy

## Request
"¿Subo ese tope (en una tarea aparte, vigilando la memoria de ClickHouse) y repito la prueba?" → "sii".
Today each API copy runs at most 3 queries at a time for all users; in the read load test p95 passes 500 ms at 4 users
while single queries take at most 254 ms (load-testing/READ-RESULTS.md, branch test/load-read).

## Clarifications
- Q: How do we choose the new limit? | A: "Probar 8, 16 y 32": repeat the load test with each and keep the one that holds most users without ClickHouse memory errors | by: Marta
- Q: Where do we change the limit? | A: "Solo en el despliegue": set CLICKHOUSE_MAX_CONCURRENT_QUERIES in k8s and Helm; the code keeps 3 as default | by: Marta
- Q: How do you accept the change? | A: "Tabla antes/después": users held, p95, errors and ClickHouse memory for each limit | by: Marta
- Q: The comparison was inconclusive. Which value do we set? | A: "Dejalo establecido a 4" | by: Marta

## Target shape
```
k8s/50-api.yaml                                   env:
deploy/helm/memtrace/templates/50-api.yaml          - name: CLICKHOUSE_MAX_CONCURRENT_QUERIES
                                                      value: "4"
```

## Decisions
- The value is 4, chosen by Marta (last clarification); then tested against 3 on request.
- Configuration only, no code change (clarification 2).
- ClickHouse memory caps (1 GB per query, 3 GB total) are not touched.

## Acceptance criteria
- [x] Kustomize and Helm set CLICKHOUSE_MAX_CONCURRENT_QUERIES to 4 | evidence: k8s/50-api.yaml and the chart template; PR #44 check "Chart matches Kustomize" pass
- [x] The deployed API runs with 4 and Overview answers | evidence: deployment env is 4; Overview 30 d with 1M traces answered 200 three times (0.86, 0.49, 0.50 s)

## Assumptions
- [x] The inconclusive measurements stay recorded in load-testing/READ-RESULTS.md on the test/load-read branch | confirmed: Marta 2026-12-14
- [x] 4 was load tested up to 50 users only, next to 3: no worse, 0 % errors (load-testing/READ-RESULTS.md) | confirmed: Marta 2026-12-14

## Next step
Waiting for approval of the new definition (value 4).

## History
