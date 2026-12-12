---
id: T-20261212-eval-alert-noise
status: done
phase: alerts (ADR-086, backlog F11)
files:
  - api/src/application/alert-metric-source.ts
  - api/tests/application/alert-metric-source-security-evaluation.test.ts
  - docs-site/platform/alerts.md
  - docs/adrs/observability/adr-086-alerts-and-cost-budgets.md
  - docs/adrs/infra/adr-098-durable-ingestion-pipeline-with-broker.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 9094867b8bd1
sessions: b120673b-69ed-4dc9-9cf9-5c99544eebe8
accepted_by: Marta
accepted_on: 2026-12-12
---
# Evaluation alerts: discount the noise of repeated runs

## Request
"F11 ¿como lo hacemos?" and "M13 ya esta hecho si". Proposal accepted in the chat ("Sip"): discount the noise of `repeats`
in the evaluation drop alert, and mark F10 and M13 as done.

## Clarifications
- Q: Do we do F11 reusing the Compare runs noise (no alert inside the noise; alert as today when above it or without repetitions), API only, no UI, and mark F10 and M13 done in the backlog and ADR-098? | A: Sip | by: Marta
- Q: With repeated evaluations, which score does the alert use? | A: La media en ambas (Recomendado) | by: Marta
- Q: If only some repetitions of the latest evaluation have finished, what does the alert do? | A: Esperar a las 3 (Recomendado) | by: Marta

## Target shape
`eval_score` rules, with a dataset repeated 3 times:

| Previous runs | Latest runs | Mode | Today | After |
|---|---|---|---|---|
| 90, 80, 100 (mean 90) | 80, 70, 90 (mean 80) | drop > 5 | compares two single runs | drop 10, noise margin 16.3: no alert |
| 90, 90, 90 | 70, 70, 70 | drop > 5 | compares two single runs | drop 20, margin 0: alert |
| no repetitions | no repetitions | drop > 5 | alert if drop > 5 | same as today |
| any | 80, 70, 90 | below 85 | looks at 90: no alert | looks at 80: alert |
| any complete run | 1 of 3 finished | both | uses the unfinished group | uses the previous complete run |

The margin is the one of Compare runs (ADR-097): 2 x pooled standard deviation x sqrt(1/nA + 1/nB).

## Decisions
- A repeated run counts as one evaluation; its score is the mean of its executions (clarification 2).
- Only complete groups count (clarification 3).
- The "previous" run is never another repetition of the latest one.
- Reuses `sampleStdDev` and `NOISE_Z` of `api/src/domain/evaluation-noise.ts`; no new model, endpoint or screen.

## Acceptance criteria
- [x] Each row of the table is covered by a test and passes | evidence: `npm test`, cases in `repeated runs` (and the earlier no-repetition tests) pass
- [x] `npm run typecheck` and `npm test` pass in `api/` | evidence: typecheck clean; 115 files passed, 26 skipped (integration), 1379 tests passed
- [x] `docs-site/platform/alerts.md` explains the behaviour and no longer says the noise is ignored | evidence: new 'Repeated runs' paragraph in alerts.md
- [x] ADR-086 and backlog show F11 done; backlog shows F10 and M13 done; ADR-098 status no longer says chaos test and autoscaling remain | evidence: edited in this commit
- [x] `python3 scripts/check-md-links.py` passes | evidence: OK: 147 Markdown files, no broken relative links

## Assumptions
- [x] A drop inside the noise is reported to the rule as a drop of 0 | confirmed: Marta 2026-12-12
- [x] The noise is applied even if the judge changed between the two runs (today's drop mode does not look at the judge either) | confirmed: Marta 2026-12-12
- [x] The minimum of evaluated items is checked against the execution with fewest items | confirmed: Marta 2026-12-12
- [x] The "not evaluated in N days" rule stays as it is | confirmed: Marta 2026-12-12

## Next step
Person validates, `/confirm`, `/accept`; then merge to main. Not tried against a running cluster.

## History
