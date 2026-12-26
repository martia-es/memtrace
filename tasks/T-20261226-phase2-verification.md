---
id: T-20261226-phase2-verification
status: done
phase: Phase 2 (Mem)
depends_on: T-20261225-lesson-effect
review: human
files:
  - api/tests/integration/lessons.test.ts
  - docs/roadmap.md
  - api/src/application/lesson-service.ts
  - api/src/adapters/outbound/postgres/postgres-lesson-effect-repository.ts
  - api/tests/application/lesson-service.test.ts
  - dashboard/src/ui/pages/LearningProblemPage.vue
  - dashboard/tests/
approved_by: Marta
approved_on: 2026-12-26
fingerprint: 9fc3a6e1ed33
sessions: 7536c6a6-e3c4-42ab-833e-e708803b5525
accepted_by: Marta
accepted_on: 2026-12-26
---
# Verify what is already built in Phase 2 and bring the roadmap up to date

## Request
«¿Como podemos mejorar la fase 2? ¿Que nos queda?» and then «Haz lo que falta».

## Clarifications
- Q: Fase 2: SDK TypeScript y guía de uso ya están hechos, aunque el roadmap no lo dice. ¿Qué hacemos ahora, cada bloque como tarea y rama aparte? | A: «Verificar y actualizar (Recommended), «Comprobar Mem», Redactar reglas solas, Probar antes de activar» | by: Marta
- Q: Si probamos una regla en conversaciones pasadas antes de activarla, ¿quién genera la respuesta nueva? | A: «Tu agente real (Recommended)» | by: Marta
- Q: «Comprobar Mem» no está definido. ¿Qué debería hacer? | A: «Diagnóstico de requisitos» | by: Marta

## Target shape
```
api/tests/integration/lessons.test.ts   + un agente no lee, edita, activa ni ve el efecto de reglas de otro (Postgres real)
docs/roadmap.md                         memtrace.mem en TypeScript y guía de integración marcados como hechos;
                                        «Patrones recurrentes» marcado como sustituido por Learning
Navegador (entorno local)               lista y página de una regla creada desde un problema, medición del efecto y aviso en la campana
```

## Decisions
- Order: this task first; then, each as its own task and branch: «Comprobar Mem» (requirements check), try a rule on past conversations with the real agent, and automatic drafting (ADR-101). The two with screens need a canvas proposal first.
- A bug found while verifying gets its own task or widens this one with a new approval.
- Bug found in the browser (2026-12-26): a rule created from a detected problem shows «Sin medición». `activeRules` passes the hashed `fingerprint` as `findingId`, so the finding is never found. Fix: the API stores the raw `findingId` in `origin_metrics` and `activeRules` reads it from there. No migration.
- Also found: «Escribirla yo» on a silent failure prefills the tool «(sin error)». Fix: leave tools empty.
- Left out: with a short time range the Learning screen says there is no analysis yet.

## Acceptance criteria
- [x] A rule created from a problem is measured (before and with the rule), checked in the browser | evidence: rule c18d981d in `tau2_airline`, before 24% (17/71), with the rule 19%, «No está funcionando»; integration test 9 passed
- [x] A silent failure does not prefill «(sin error)» as a tool | evidence: browser, problem c38470e553a57e08, tools field empty after `make dashboard`
- [x] An integration test against real Postgres shows one agent cannot read, change or activate another's rules, nor see their effect | evidence: `lessons.test.ts` on a throwaway postgres:16 with all migrations, 8 passed
- [x] The rule list, rule page, effect measurement and bell notice are checked in the browser | evidence: list and page show the measurement; bell shows «Una regla no está funcionando»; api 1607 and dashboard 1264 tests pass, types clean
- [x] The roadmap matches the code (TypeScript `memtrace.mem`, integration guide, recurring patterns) | evidence: `git diff docs/roadmap.md`

## Assumptions
- [x] Test data created for the browser check in the local cluster may stay there (rule «Prueba: confirmar antes de cambiar la reserva» in `tau2_airline`, its activation backdated to 2026-11-22 by SQL so there is data to measure) | confirmed: Marta 2026-12-26

## Next step
Marta validates, `/confirm`, `/accept`; then merge to main. The local cluster runs this branch's api and dashboard.

## History
