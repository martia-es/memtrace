---
id: T-20261218-evaluator-targets
status: done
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
accepted_by: Marta
accepted_on: 2026-12-18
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
- [x] Migración 059 copia los objetivos existentes y quita la columna; registrada en `kustomization.yaml` y Helm (paridad) | evidence: Postgres 16 desechable (podman) con 001-058 y datos: config activa 0.9 + archivada 0.6 del mismo nombre → `evaluator_targets` = `attack_resisted 0.9`; el booleano sin objetivo no se copia; columna `target_pass_rate` eliminada; las 3 configs se conservan; 059 dos veces sin error; `check-helm-parity.py` OK
- [x] `GET`/`PUT /evaluator-targets` con permiso technical; sin fila devuelve el 80 % | evidence: además hay `DELETE` y el permiso se llama `evaluator:manage`; servicio y dominio con tests unitarios; repositorio contra Postgres real (`tests/integration/evaluator-targets.test.ts`, 4 pasan: upsert, borrado, CHECK de rango, cascada). **No probado por HTTP real** (rutas, auth y permiso solo por tipos y patrón de las rutas existentes)
- [x] Los gates de deploy y de prompts usan los objetivos nuevos | evidence: `deploy-gate-service.test.ts` ("judges each evaluator against its own target") pasa; `prompt-gate-service` cambiado igual, su test de integración necesita ClickHouse y queda sin ejecutar
- [x] Las score configs ya no exponen ni aceptan `targetPassRate` | evidence: `npm run typecheck` en `api/` y `dashboard/` limpios tras quitarlo de dominio, repo, esquemas, contrato y formularios
- [x] Un technical edita el objetivo desde la tarjeta en Quality trends y la barra, la gráfica y el aviso «Needs attention» cambian | evidence: `tests/ui/components/OfflineEvalPanel.test.ts` monta el panel real con un run al 52 %: el technical pulsa «Target 80% · Edit», escribe 50 y guarda → se llama a `setEvaluatorTarget` con 0.5, la marca de la barra pasa de `left: 80%` a `50%` y desaparece «Below target»; sin el permiso no hay enlace; `EvaluatorTargetModal.test.ts` (3 pasan). La gráfica y la lista usan el mismo mapa `targets` (`offline-eval-chart-option.test.ts`). Probado con componentes, **no en el navegador contra la API real**: queda en el plan de pruebas de Marta
- [x] ADR nuevo + tabla de ADRs + roadmap + docs-site actualizados; `check-md-links.py` y `check-helm-parity.py` pasan | evidence: ADR-108, README de ADRs (060 pasa a «Superseded by ADR-108»), roadmap, `docs-site/platform/{evaluation,annotations,api,assistants,prompts}.md` y `permissions.json`; links OK (254 ficheros), paridad OK
- [x] `npm run typecheck` y `npm test` pasan en `api/` y `dashboard/` | evidence: api 1429 passed / 267 skipped; dashboard 1139 passed; typecheck limpio en ambos; `npm run build` del dashboard OK

## Assumptions
- [x] Rango válido del objetivo 1–100 % (el mismo que hoy); fuera de rango, 400 (el handler traduce `ValidationError` a 400) | confirmed: Marta 2026-12-18
- [x] Borrar un objetivo = volver al 80 % (se elimina la fila); hay `DELETE` para ello | confirmed: Marta 2026-12-18
- [x] Los SDK no cambian (no conocen el almacén ni el objetivo) | confirmed: Marta 2026-12-18
- [x] El permiso nuevo se llama `evaluator:manage` y lo tiene solo `technical` (no `org_admin`), como se pidió; la migración lo siembra y el catálogo de `docs-site` lo lista | confirmed: Marta 2026-12-18
- [x] El ADR nuevo es el 108 (el 106 y el 107 ya existían); los comentarios del código citan ADR-108 | confirmed: Marta 2026-12-18
- [x] La marca vertical de la barra ya seguía el objetivo (estilo en línea que pisa el 80 % del CSS): no hizo falta cambiarla | confirmed: Marta 2026-12-18
- [x] El botón de editar es un enlace «Target N % · Edit» (sin icono de lápiz) en el pie de la tarjeta, solo en evaluadores de pass rate | confirmed: Marta 2026-12-18

## Next step
Marta valida con el plan de pruebas (levantar con `make up`/`make api`/`make dashboard`, migración 059 incluida) y ejecuta `/confirm T-20261218-evaluator-targets` y `/accept T-20261218-evaluator-targets`; después se fusiona a main.

## History
- 2026-12-18 definición creada en el worktree `.worktrees/evaluator-targets` (rama `feat/evaluator-targets`).
- 2026-12-18 aprobada por Marta; construido en 2 commits (API, dashboard) más ADR-108 y docs; pasa a verificación.
