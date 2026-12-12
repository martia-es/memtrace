---
id: T-20261212-pricing-in-use
status: done
phase: Dashboard UX
review: human
files:
  - api/src/domain/model-savings.ts
  - api/src/domain/model-savings.test.ts
  - api/src/application/model-quality-service.ts
  - api/src/application/ports/trace-repository.ts
  - api/src/adapters/outbound/clickhouse/
  - api/src/adapters/inbound/http/
  - api/src/app/api/v1/experiments/[experimentId]/model-usage/
  - api/tests/
  - dashboard/src/application/identity-api.ts
  - dashboard/src/adapters/
  - dashboard/src/domain/
  - dashboard/src/ui/pages/ModelPricingPage.vue
  - dashboard/src/ui/components/
  - dashboard/src/ui/i18n/
  - dashboard/tests/
  - docs-site/platform/model-pricing.md
  - docs-site/platform/api.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: b5b1a6011610
sessions: 626ed13a-7dd3-4684-8c27-0fa1ce49013b
accepted_by: Marta
accepted_on: 2026-12-12
---
# Model pricing opens on the models you use

## Request
«A esta vista no le veo mucho sentido ¿para que es?» → proposal (canvas board 75, middle version):
«okay me gusta, vamos a implementarlo asi».

## Clarifications
- Q: What does «Compare» do next to the cheaper model? | A: Lado a lado: panel with price, Elo and estimated cost of both models, and a link to Evaluations. Runs nothing. | by: Marta
- Q: Suggestions only for cheaper models with Elo at most 15 points lower and from providers already used? | A: Sí, 15 puntos | by: Marta
- Q: Does the full catalog keep its «Needs review» filter? | A: Sí, dentro | by: Marta

## Target shape
Model pricing, two tabs:

- **In use** (default): three figures (spend 30 days · you could save · without quality score) and one row per model:
  model and provider · spend with bar and % · in/out price per 1M · Elo with bar · right side:
  «−62 % with model-x» + Compare, or «Good price», or Confirm match.
- **Full catalog**: today's table with All models / Needs review.

Compare opens a panel: both models side by side (input price, output price, Elo, estimated cost of the
last 30 days with your tokens) and «Try it in Evaluations».

API: `GET /api/v1/experiments/{id}/model-usage` (new, `experiment:read`): per model in use, tokens,
cost, provider, prices, Elo and the suggested alternative (or null); plus totals.

## Decisions
- Saving = same input and output tokens of the last 30 days at the alternative's price.
- Alternative = cheapest catalog model with Elo ≥ current − 15, strictly cheaper for those tokens, from a
  provider among those of the models in use (Clarification 2).
- Computed in the API as a pure domain function; the dashboard only shows it.

## Acceptance criteria
- [x] The page opens on «In use» with the three figures and one row per model in the traces | evidence: UI tests «the In use tab» pass (not yet checked in a real browser or against ClickHouse)
- [x] Saving and suggestion follow the rule above (unit tests with cheaper, not similar, other provider, no Elo) | evidence: `api/tests/domain/model-savings.test.ts` and route test «usage and cheaper options» pass
- [x] Compare opens the side-by-side panel with a link to Evaluations | evidence: UI test «compares both models side by side» passes
- [x] «Full catalog» keeps the current table, «Needs review» and match confirmation; `?review=1` from the bell still works | evidence: existing quality, filter, banner and confirmation UI tests pass with `?show=all`
- [x] api and dashboard typecheck and tests pass; dashboard builds | evidence: typecheck clean; api 1389 passed (252 skipped), dashboard 1060 passed; build ok
- [x] User guide and API page in docs-site updated | evidence: `model-pricing.md` and `api.md` edited; `check-md-links.py` OK

## Assumptions
- [x] A score that left the Arena leaderboard is never suggested as alternative | confirmed: Marta 2026-12-12
- [x] The provider of a model in use is the one in the price catalog for its name | confirmed: Marta 2026-12-12
- [x] With no calls in 30 days, «In use» shows an empty state that points to Full catalog | confirmed: Marta 2026-12-12
- [x] A model without Elo or without price gets no suggestion and does not add to the saving | confirmed: Marta 2026-12-12
- [x] Old links `?show=in_use` open the «In use» tab | confirmed: Marta 2026-12-12

## Next step
Marta checks it in the browser (`make api && make dashboard`), then `/confirm` and `/accept`; merge after that.

## History
