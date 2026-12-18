---
id: T-20261218-evaluator-targets
status: in_progress
phase: Evaluación (objetivo de calidad por evaluador)
review: human
files:
  - migrations/postgres/
  - kustomization.yaml
  - deploy/helm/
  - api/src/
  - api/tests/
  - dashboard/src/
  - docs/adrs/evaluation/
  - docs/adrs/README.md
  - docs/roadmap.md
  - docs-site/
  - tasks/T-20261218-evaluator-targets.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: bfca93a803c9
sessions: 3f36ef96-5162-4342-9cc3-b7be2a944d4e
---
# Objetivo de pass rate propio del evaluador (fuera de las score configs)

## Request
"los target donde se definen?" → "no veo donde puedo editar el umbral" → "en el score config lo que definimos es la rúbrica… esto es diferente a un evaluador" → "pero eso está mal porque estás intentando equiparar rúbricas a evaluadores??" → "Hazlo si". Hoy el objetivo (por defecto 80 %) se guarda en la score config boolean y se une al evaluador por tener el mismo nombre (ADR-060). Hay que separarlos: el objetivo es del evaluador, editable desde Quality trends.

## Clarifications
- Q: ¿Dónde se guarda el objetivo de un evaluador? | A: Tabla propia en Postgres | by: Marta
- Q: ¿Qué hacemos con los objetivos que ya están en score configs boolean? | A: Copiarlos y quitarlos de la rúbrica (se retira `targetPassRate` de score configs, también de la API) | by: Marta
- Q: ¿Dónde se edita el objetivo en la UI? | A: En la tarjeta del evaluador en Quality trends | by: Marta
- Q: ¿Quién puede cambiar el objetivo? | A: Rol technical | by: Marta
- Q: ¿Propuesta en el artifact antes de construir la UI? | A: No, basta el mock del task | by: Marta
- Q: ¿La marca vertical de las barras (hoy fija al 80 %) y la gráfica siguen el objetivo real? | A: Sí, entra en esta tarea | by: Marta
- Q: ¿ADR nuevo que reemplace al 060? | A: Sí, un ADR nuevo en docs/adrs/evaluation/ | by: Marta

## Target shape
Datos (Postgres, migración `059_evaluator_targets.sql`):
```
evaluator_targets(experiment_id, evaluator_name, target_pass_rate, updated_by, updated_at)  PK (experiment_id, evaluator_name)
```
La migración copia a esa tabla los `target_pass_rate` de las score configs boolean y borra la columna de `score_configs`.

API: `GET /experiments/{id}/evaluator-targets` y `PUT /experiments/{id}/evaluator-targets/{name}` (technical). Sin fila = 80 % (`DEFAULT_TARGET_PASS_RATE`). `targetPassRate` desaparece de los DTOs de score config. Los gates de deploy y de prompts (`deploy-gate-service`, `prompt-gate-service`) leen de `evaluator_targets` en vez de score configs. Acceso tras interfaz (puerto + repositorio Postgres), sin SQL en handlers.

UI (Quality trends, tarjeta de evaluador):
```
┌ attack_resisted ─────────── Stable ┐
│ 52%  pass rate        ✎ target 80% │   ← lápiz abre modal
│ ▓▓▓▓▓▓░░░░░░░░░|░░░░░░░ (marca = objetivo real)
└────────────────────────────────────┘
Modal «Target for attack_resisted»:  [ 80 ] %   [Save]  (vacío = 80 por defecto)
```
Se usa el componente `TextInput`/`Button`/modal de `dashboard/src/ui/components/`. Solo technical ve el lápiz. La marca de `OfflineTrendView.vue` y la línea de objetivo de la gráfica usan el objetivo de cada evaluador. `ScoreConfigsPanel` y `NewScoreConfigModal` pierden el campo «Target pass rate».

Docs: ADR nuevo en `docs/adrs/evaluation/` (reemplaza al 060, tabla de `docs/adrs/README.md`), línea del roadmap, `docs-site/platform/evaluation.md`, `annotations.md`, `api.md`.

## Decisions
- Tabla propia por (experimento, nombre de evaluador): el evaluador no es una entidad en la base de datos (sus scores van a ClickHouse), el nombre es su identidad. | clarificación 1
- Se retira el campo de la rúbrica y de la API en vez de dejarlo de respaldo: mantener dos fuentes repetiría la confusión. | clarificación 2
- Edición donde se ve el dato, solo para technical (afecta a los gates de deploy). | clarificaciones 3 y 4

## Acceptance criteria
- [ ] Migración 059 copia los objetivos existentes y quita la columna; registrada en `kustomization.yaml` y Helm (paridad)
- [ ] `GET`/`PUT /evaluator-targets` con permiso technical; sin fila devuelve el 80 %
- [ ] Los gates de deploy y de prompts usan los objetivos nuevos
- [ ] Las score configs ya no exponen ni aceptan `targetPassRate`
- [ ] Un technical edita el objetivo desde la tarjeta en Quality trends y la barra, la gráfica y el aviso «Needs attention» cambian
- [ ] ADR nuevo + tabla de ADRs + roadmap + docs-site actualizados; `check-md-links.py` y `check-helm-parity.py` pasan
- [ ] `npm run typecheck` y `npm test` pasan en `api/` y `dashboard/`

## Assumptions
- [ ] Rango válido del objetivo 1–100 % (el mismo que hoy); fuera de rango, 400
- [ ] Borrar un objetivo = volver al 80 % (se elimina la fila)
- [ ] Los SDK no cambian (no conocen el almacén ni el objetivo)

## Next step
Marta aprueba con `/approve T-20261218-evaluator-targets`. Después: migración, puerto y repositorio, endpoints, gates, UI, ADR y docs.

## History
- 2026-12-18 definición creada en el worktree `.worktrees/evaluator-targets` (rama `feat/evaluator-targets`).
