---
id: T-20261226-test-rule
status: verification
phase: Phase 2 (Mem)
depends_on: T-20261226-check-mem
review: human
files:
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - sdk/python/
  - sdk/typescript/
  - sdk/conformance/
  - analytics/mem/
  - migrations/postgres/070_lesson_overrides.sql
  - docs/adrs/
  - docs/roadmap.md
  - docs-site/
  - kustomization.yaml
  - deploy/helm/memtrace/migrations/postgres/070_lesson_overrides.sql
approved_by: Marta
approved_on: 2026-12-26
fingerprint: b858edaa3e1e
sessions: 7536c6a6-e3c4-42ab-833e-e708803b5525
---
# Try a rule on past conversations with the real agent before approving it

## Request
«Haz lo que falta» (Phase 2), block «Probar antes de activar».

## Clarifications
- Q: ¿Quién genera la respuesta nueva al probar una regla? | A: «Tu agente real (Recommended)» | by: Marta
- Q: ¿Apruebas la pantalla (canvas, `MemProbarRegla`), con tu valoración a mano? | A: «Ok» | by: Marta
- Q: ¿Cómo lo activa el agente? | A: «El mismo interruptor (Recommended)» (MEMTRACE_ALLOW_PROMPT_OVERRIDE) | by: Marta
- Q: ¿Qué pasa con las marcas «Sí» / «Sigue mal» al salir? | A: «No se guardan (Recommended)» | by: Marta

## Target shape
On a rule that is not yet approved, a card «Probar antes de activar» (board `MemProbarRegla`): choose a non-production deployment, up to 10 failed conversations, before / with the rule side by side, mark each.

```
GET  /experiments/{id}/lessons/{lessonId}/test-cases        -> [{ traceId, question, answer }]
POST /experiments/{id}/lessons/{lessonId}/test              { deploymentId, traceId } -> { reply, traceId, applied }
agent: same header x-memtrace-prompt-override and opt-in; lessons.get() (Python, TypeScript) also returns the tried rule
```

## Decisions
- Extends ADR-071: a short-lived token, only its hash stored, now for a lesson version (new table `lesson_overrides`). ADR-071 and ADR-104 are amended.
- One call per conversation, only the first message (as ADR-071, no multi-turn replay).
- Test runs are marked `memtrace.playground` and left out of Mem episodes, so they do not move the measurement or the findings.
- `applied=false` is shown in red: the agent did not take the rule.
- The new migration must be registered in `kustomization.yaml` and copied to the Helm chart (a test enforces it).

## Acceptance criteria
- [x] With `weather_assistant` in dev, a proposed rule is tried and the new answer is shown next to the old one with `applied` true, checked in the browser | evidence: Chrome, 2026-12-27, agent of this branch on :8010 with claude-haiku-5-5: the Zorgon reply starts with «Solo cubro la Tierra.», no red warning
- [x] Without the opt-in, or for another agent's token, the rule is not served | evidence: bogus token not served (earlier check); sdk/python/tests/test_lessons.py, pytest 487 passed
- [x] Production deployments are refused | evidence: api/tests/application/lesson-test-service.test.ts «refuses production…»; npm test api 1612 passed
- [x] Test runs do not count in Mem | evidence: analytics/mem/mem/clickhouse_client.py excludes memtrace.playground traces; pytest 44 passed (checked in code, not end to end)
- [x] Python and TypeScript SDKs pass their shared scenarios; types and tests pass | evidence: api/dashboard typecheck ok; api 1612, dashboard 1270, sdk python 487, sdk typescript 158 tests passed
- [x] docs-site (en, es), ADRs and roadmap are up to date | evidence: commit b4ef12f0 (docs-site en/es, roadmap, ADR-071); ADR-104 line 98

## Assumptions
- [ ] Only who can approve rules (`lesson:approve`) can try them, since the agent's tools really run
- [ ] A hand-written rule with no failed conversations attached has no test card
- [ ] The SDKs are not released to PyPI/npm in this task

## Next step
Validation by Marta, then merge. The example agents do not call lessons.get(): the browser check used a temporary wrapper.

## History
