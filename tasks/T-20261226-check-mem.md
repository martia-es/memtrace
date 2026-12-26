---
id: T-20261226-check-mem
status: done
phase: Phase 2 (Mem)
depends_on: T-20261226-phase2-verification
review: human
files:
  - api/src/
  - api/tests/
  - dashboard/src/
  - dashboard/tests/
  - docs-site/platform/api.md
  - docs-site/es/platform/api.md
  - docs-site/library/mem.md
  - docs-site/es/library/mem.md
  - docs/roadmap.md
approved_by: Marta
approved_on: 2026-12-26
fingerprint: 7fca53246b3b
sessions: 7536c6a6-e3c4-42ab-833e-e708803b5525
accepted_by: Marta
accepted_on: 2026-12-26
---
# «Check Mem»: what Mem needs to learn from an agent

## Request
«Haz lo que falta» (Phase 2), block «Comprobar Mem».

## Clarifications
- Q: «Comprobar Mem» no está definido. ¿Qué debería hacer? | A: «Diagnóstico de requisitos» | by: Marta
- Q: ¿Apruebas la pantalla propuesta (canvas, `MemComprobar`)? | A: «Si» | by: Marta
- Q: ¿Sobre qué periodo cuenta las conversaciones? | A: «El rango de arriba» | by: Marta
- Q: ¿Cuándo está bien «se sabe cuáles salieron mal»? | A: «Desde el 50 %» | by: Marta

## Target shape
Button «Comprobar Mem» on the Learning screen opens a modal (canvas board `MemComprobar`):

| Requirement | Correct | Improvable | Missing |
|---|---|---|---|
| Conversations arrive (range of the top selector) | 1 or more | | 0 |
| Environment known | some trace has one | | none |
| Bad runs known (share of conversations whose outcome is not `unknown`) | 50 % or more | over 0 % | 0 % |
| Mem analysed them (a discovery run in the range) | yes | | no |
| AI model to suggest rules | configured | | not configured |

```
GET /api/v1/experiments/{id}/mem/readiness?from&to
{ conversations, withSignal, environments: ["dev"], lastAnalysisAt, problems, aiModelConfigured }
```

## Decisions
- One new read-only endpoint, same access as `mem/patterns`; no migration. The status of each row is decided in the dashboard domain.
- UI in Spanish and English with the existing components; docs-site in both languages.

## Acceptance criteria
- [x] The modal shows the five requirements with the state of the table, checked in the browser on an agent with data | evidence: `tau2_airline`, 30 d: 406 conversations ok, environment dev ok, signals 13% improvable, analysis ok, model missing; «Ir a Ajustes» opens Modelo de IA
- [x] Someone without access to the agent cannot read the endpoint | evidence: `mem-readiness-route.test.ts` (403 other agent, 401 without a valid key)
- [x] Types and tests of `api/` and `dashboard/` pass | evidence: api 1609, dashboard 1269, typecheck clean
- [x] docs-site (en, es) and the roadmap are up to date | evidence: `check-md-links.py` OK

## Assumptions
- [x] Anyone who can see the agent sees the check; «Ir a Ajustes» appears only for those who manage the organization | confirmed: Marta 2026-12-26
- [x] «Cómo enviar el resultado» opens the docs-site section about `memtrace.outcome` | confirmed: Marta 2026-12-26

## Next step
Marta validates, `/confirm`, `/accept`; then merge to main.

## History
