---
id: T-20261226-test-rule
status: in_progress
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
- [ ] With `weather_assistant` in dev, a proposed rule is tried and the new answer is shown next to the old one with `applied` true, checked in the browser
- [ ] Without the opt-in, or for another agent's token, the rule is not served
- [ ] Production deployments are refused
- [ ] Test runs do not count in Mem
- [ ] Python and TypeScript SDKs pass their shared scenarios; types and tests pass
- [ ] docs-site (en, es), ADRs and roadmap are up to date

## Assumptions
- [ ] Only who can approve rules (`lesson:approve`) can try them, since the agent's tools really run
- [ ] A hand-written rule with no failed conversations attached has no test card
- [ ] The SDKs are not released to PyPI/npm in this task

## Next step
Pushed. Pending: end-to-end check in the browser (Chrome extension not connected) with a valid model key for weather_assistant (401 with the one in its .env). Verified so far: the agent takes the rule with a valid token (resolved_count 1; a bogus token does not). Test data in local Postgres: rule «Prueba: lugares que no existen en la Tierra». To try it, point the weather deployment at an agent running this branch SDK with MEMTRACE_ALLOW_PROMPT_OVERRIDE=true that calls lessons.get().

## History
