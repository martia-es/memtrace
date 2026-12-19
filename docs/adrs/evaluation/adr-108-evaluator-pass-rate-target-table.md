# ADR-108: Pass Rate Target Stored per Evaluator, Not on the Score Config

* **Status**: Accepted
* **Date**: 2026-12-18
* **Deciders**: MemTrace Core Team
* **Relates to**: [ADR-037](adr-037-human-annotations-storage-and-api.md), [ADR-052](../identity/adr-052-permission-based-roles-and-external-identity-mapping.md), [ADR-064](../governance/adr-064-ci-triggered-deployments-with-evaluation-gate.md), [ADR-070](../prompts/adr-070-prompt-promotion-gate.md)
* **Supersedes**: ADR-060 (retired; see the table in [README](../README.md))

## Context and Problem Statement

A pass/fail evaluator (`attack_resisted`, `no_pii_leak`...) is judged against a **target pass rate**: 80 % unless told otherwise. ADR-060 let the user change it by writing it on the **score config** that has the same name as the evaluator.

That conflated two different things:

* A **score config** is a *rubric*: what a person may score on a trace and on which scale, so labels from different people are comparable (ADR-036). It exists for human annotation.
* An **evaluator** is *code* that scores automatically (SDK, ADR-028). Its quality target is a decision about that evaluator, not about a labelling scale.

Consequences seen in use: an evaluator like `attack_resisted` has no rubric at all, so there was nowhere to set its target in the UI; the only way was to create a boolean rubric with the same name, joined by string equality. The target also decides the **deploy gate** (ADR-064) and the **prompt gate** (ADR-070), so a rubric edit could silently block a release.

## Decision

### 1. The target is a row per (experiment, evaluator name)

```sql
evaluator_targets(experiment_id, evaluator_name, target_pass_rate, updated_by, updated_at)
PRIMARY KEY (experiment_id, evaluator_name)   -- target_pass_rate in (0, 1]
```

* **Postgres**, like score configs: tiny, transactional, edited by people. The scores themselves stay in ClickHouse (ADR-044).
* The evaluator has no entity of its own in Postgres (it exists as a `name` on score rows), so **its name is its identity** within an experiment. A renamed evaluator starts again at the default.
* **No row = the default**, 80 % (`DEFAULT_TARGET_PASS_RATE`). Removing the row returns to it; there is no "null target".

### 2. A new permission, `evaluator:manage`, granted to `technical`

Changing a target can block a deploy, so it is not folded into `scoreconfig:manage`. Reading targets needs only access to the experiment (they are shown on every evaluator card).

### 3. The API exposes the target as its own resource

`GET /experiments/{id}/evaluator-targets`, `PUT` and `DELETE /experiments/{id}/evaluator-targets/{evaluatorName}`. `targetPassRate` is **removed** from the score config DTOs and bodies (a breaking change to the public contract, accepted: the field was recent and the replacement is one call).

### 4. Everything that judges a pass rate reads this table

The Quality trends cards, charts and "Needs attention" list (dashboard), the deploy gate and the prompt gate. None of them reads score configs for targets any more.

### 5. Migration 059 moves existing data

It copies every `score_configs.target_pass_rate` into `evaluator_targets` (an active config wins over an archived one with the same name), then drops the column and its constraint. Idempotent: if the column is already gone it does nothing.

## Alternatives Considered

| Option | Why not |
|---|---|
| Keep it on the score config and add a UI to create a rubric from the evaluator card | Keeps the name-equality join and the confusion between rubric and evaluator. |
| Declare the target in the SDK (`run_experiment(..., targets={...})`) | Versioned with code, but not editable from the UI and a target change would need a code change and a new run; the SDK also must not know policy that gates deploys. Could be added later as a way to *propose* a value. |
| A first-class `evaluators` table (id, name, kind, target) | The right shape if evaluators gain more metadata (owner, description, threshold per dataset). Not needed for one number; the `(experiment, name)` key can become a foreign key to it without changing the API. |
| Store targets in ClickHouse next to the scores | Low volume, edited by people, needs upsert and permissions: it is Postgres data (ADR-013). |

## Consequences

* The target of any evaluator can be set from its card in **Evaluations → Quality trends**, including evaluators that have no rubric (red-team, code metrics).
* Score configs are purely rubrics again.
* One extra Postgres read in each gate check (replacing the read of score configs): no new cost.
* Targets are per experiment and per name: two experiments never share a target, and a renamed evaluator loses its target. Both are visible and reversible.
* Open: a target per dataset (a stricter bar on the golden dataset than on a smoke one) is not supported; it would extend the primary key with a nullable `dataset_id`.
