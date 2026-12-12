---
id: T-20261212-model-quality-precompute
status: done
phase: Dashboard UX
review: human
files:
  - k8s/30-clickhouse-migrations.yaml
  - migrations/clickhouse/020_model_quality_match.sql
  - api/src/
  - api/tests/
  - api/package.json
  - api/Dockerfile
  - k8s/86-model-quality-sync.yaml
  - k8s/05-network-policies.yaml
  - deploy/helm/
  - kustomization.yaml
  - Makefile
  - docs/adrs/
  - docs-site/
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 524ed3889bc8
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
accepted_by: Marta
accepted_on: 2026-12-12
---
# Precompute the model quality matching once a day

## Request
«La comparacion de modelos no puede hacerse 1 vez al dia o crear la vista materializada que se calcule cada x tiempo? no veo necesario tenerlo en real time en cada llamada.»

## Clarifications
- Q: ¿Dónde guardamos el resultado calculado una vez al día? | A: Tabla en base de datos | by: Marta
- Q: Objetivos de rapidez y carga | A: «el 95% de las respuestas en 500ms» y «20 mil usuarios entrando a la vez» | by: Marta
- Q: ¿por que a las 3:45? ¿no podemos recibir un evento cuando el de las 3:30 termine? por si hubiese error o algo que no hagaos algo en vano | A: «¿no podemos recibir un evento cuando el de las 3:30 termine?» | by: Marta

## Target shape
```
03:30 CronJob model-quality-sync
          1º paso: sincroniza el ranking (Python, sin cambios)  -> memtrace.model_quality
          2º paso (solo si el 1º termina bien): cruce (TypeScript, imagen de la API)
                   catálogo de precios × ranking -> memtrace.model_quality_match
API   lee model_quality_match y aplica encima las decisiones de la organización (se ven al momento)
```
Tabla `model_quality_match`: una fila por clave de modelo, con la coincidencia exacta (si la hay) y los candidatos ordenados.
Es un catálogo público: sin datos de ninguna organización.

Las pantallas y respuestas de la API no cambian.

## Decisions
- Se guarda en ClickHouse junto a `model_quality` (clarificación 1; recomendación de «tabla en base de datos»).
- El cruce es el segundo paso del mismo CronJob (el 1º como initContainer): si la sincronización falla, no se ejecuta y la tabla queda como estaba (clarificación 3).
- El job reutiliza las funciones de `api/src/domain/model-quality.ts`; no se duplica la lógica en Python.
- El ADR-025 se amplía; no se crea otro.

## Acceptance criteria
- [x] Los tests muestran que el resultado es el mismo que el cálculo actual (exactos, candidatos, confirmados y rechazados) | evidence: `npm test` 1393 pasan; comparación con el código anterior sobre los catálogos locales (5192 ids, 837 entradas): resultado idéntico
- [x] La API no compara precios contra ranking al atender peticiones | evidence: `matchCatalog` solo lo llama `refreshModelMatches` (job); la API lee `model_quality_match`
- [x] Confirmar o rechazar un modelo se refleja en la siguiente carga | evidence: tests de `model-quality-service` (confirmar, rechazar, limpiar) pasan
- [x] `npm run typecheck`, `npm test` y la paridad Helm/Kustomize pasan | evidence: local sin errores; PR #35 «Chart matches Kustomize» pass
- [x] En local, `/model-quality/pending` responde en menos de 500 ms | evidence: captura de Marta: `pending` 56 ms (antes 1,66 s), todas las peticiones por debajo de 150 ms; «va infinitamente mas rapido»

## Assumptions
- [x] Si la tabla está vacía (instalación nueva), no se muestran candidatos hasta que corra el job | confirmed: Marta 2026-12-12
- [x] Pedir los pendientes solo al abrir la campana y unificar peticiones repetidas quedan para otra tarea | confirmed: Marta 2026-12-12

## Next step
Código, tests y ADR hechos (commit 1078c2f). Desplegado en local (job: 2044 claves en 53 ms). Medido y validado; fusionado. Falta que la persona confirme las suposiciones y acepte la tarea. Hecho antes: a `api_writer` sobre la tabla nueva en `k8s/30-clickhouse-migrations.yaml` y su plantilla Helm (fichero añadido a la tarea, pendiente de la persona), desplegar en local y medir.
Comparado con los catálogos locales (5192 ids, 837 entradas): mismo resultado que antes; por petición 1128 ms → 7 ms, job 6 ms.

## History
- 2026-12-12: definida.
