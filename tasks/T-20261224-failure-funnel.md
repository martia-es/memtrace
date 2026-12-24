---
id: T-20261224-failure-funnel
status: done
phase: Dashboard UX (docs/backlog.md M12)
review: human
files:
  - api/src/
  - dashboard/src/
  - docs/backlog.md
  - docs-site/platform/
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 892f34b0dbf8
sessions: 5f4b5ecc-ec50-4ef9-84be-a8c68953b4b9
accepted_by: Marta
accepted_on: 2026-12-24
---
# Agent page: failure-to-fix funnel (M12)

## Request
"¿Por que esta a medias? ¿Que falta?" ... "y como arreglamos el problema inicial que te dije?" — "si" (create the task and the canvas proposal).

## Clarifications
- Q: ¿Qué es «corregido»? Propuesta: el caso está en un dataset y pasó en la última evaluación | A: si | by: Marta
- Q: ¿Qué contamos como respuesta «fallida»? | A: Todo lo malo (Recomendado) | by: Marta
- Q: ¿Cuándo contamos un fallo como «revisado»? | A: Una persona lo puntuó (Recomendado) | by: Marta
- Q: ¿Qué fallos cuenta el embudo? | A: Los del periodo (Recomendado) | by: Marta
- Q: ¿Qué pasa al pulsar un paso? | A: Ver esos fallos (Recomendado) | by: Marta

## Target shape
Canvas https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD: board 135 (placement) and "M12 · Proposal: failure-to-fix funnel".

    From failure to fix            Failures in the selected period
    [70 Failed] [24 Reviewed] [9 In a dataset] [3 Fixed]
    click on a step -> list of failures with "Open trace"

The card sits next to "Why conversations fail" in the agent summary.

## Decisions
- New read endpoint behind the existing hexagonal layers; no new store, no ADR.
- Failure reasons (error, low score, human low, user dislike) reuse `domain/prompt-failure.ts`.

## Acceptance criteria
- [x] The agent page shows the four counts for the selected period | evidence: tests/application/failure-funnel-service.test.ts and tests/ui/failure-funnel.test.ts pass; not seen on a running app
- [x] Clicking a step lists its failures, each linking to its trace | evidence: tests/ui/failure-funnel.test.ts passes (listing); the trace link was not clicked on a running app
- [x] docs-site explains the funnel and what "Fixed" means | evidence: paragraph in docs-site/platform/assistants.md; check-md-links.py OK

## Assumptions
- [x] Each step is a subset of the previous one; adding a failure to a dataset counts as reviewing it | confirmed: Marta 2026-12-24
- [x] "Passed" = no failed check nor low score for that item; if it is in several datasets, the latest run of each must pass | confirmed: Marta 2026-12-24
- [x] Repeated runs of one evaluation count together: all must pass | confirmed: Marta 2026-12-24
- [x] The card is hidden when nothing failed, and loads apart from the rest of the summary | confirmed: Marta 2026-12-24
- [x] Same kind of scan limit as the prompt failures list (1000 traces); if reached, the card says the counts are partial | confirmed: Marta 2026-12-24
- [x] Whoever can see the agent summary and traces sees the funnel | confirmed: Marta 2026-12-24

## Next step
Marta validates on the running app (deploy from this branch with `make api dashboard`), then merge.

## History
