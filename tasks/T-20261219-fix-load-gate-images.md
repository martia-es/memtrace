---
id: T-20261219-fix-load-gate-images
status: done
phase: F8 Operación en producción
review: human
files:
  - .github/workflows/load-gate.yml
approved_by: Marta
approved_on: 2026-12-19
fingerprint: 7b6d5fa046eb
sessions: f8b4f6d7-6501-4c58-8ae0-a913f20ce454
accepted_by: Marta
accepted_on: 2026-12-19
---
# Arreglar el load gate nocturno

## Request
"arregla el load gate por favor"

## Clarifications
- Q: ¿Qué falla y cómo se arregla? | A: El gate falla desde el 17/12 (query_p95 = 503 en /metrics/overview). Causa: el workflow construye `memtrace/api:dev` e `ingest:dev`, pero `helm install` usa `ghcr.io/martia-es/memtrace/api:<appVersion>` (release antigua, aún consulta `span_topics`, tabla ya borrada por la migración 026). Arreglo propuesto: pasar `--set images.api.repository=memtrace/api,images.api.tag=dev` y lo mismo para ingest. | by: Marta (petición "arregla el load gate"; solución pendiente de su `/approve`)

## Target shape
En `.github/workflows/load-gate.yml`, el paso de instalación pasa a:

    helm install memtrace deploy/helm/memtrace -n memtrace --create-namespace \
      --set images.api.repository=memtrace/api --set images.api.tag=dev \
      --set images.ingest.repository=memtrace/ingest --set images.ingest.tag=dev

Así el gate prueba el código de `main`, no la última release publicada.

## Decisions
- Solo api e ingest: son las únicas imágenes que el gate construye y las únicas cuyos pods espera (rollout status).
- No se toca el chart ni los umbrales: el fallo no es de rendimiento.

## Acceptance criteria
- [x] El workflow instala api e ingest con las imágenes locales `:dev` | evidence: `helm template` con los `--set` muestra `image: memtrace/api:dev` y `memtrace/ingest:dev`
- [x] Una ejecución manual (workflow_dispatch) del gate termina en verde | evidence: ejecución 50507542609 en `fix/load-gate-images`, conclusión `success`; Marta lo validó ("Todo ok")

## Assumptions
- [x] Las demás imágenes (dashboard, docs, analytics) pueden seguir viniendo de GHCR: el gate no las usa. | confirmed: Marta 2026-12-19
- [x] `imagePullPolicy` no fuerza descarga con tag `dev` (se comprobará en la ejecución). | confirmed: Marta 2026-12-19

## Next step
Esperar `/approve T-20261219-fix-load-gate-images`; luego editar el workflow, subir la rama y lanzar el gate a mano.

## History
- 2026-12-19: diagnosticado con los logs de la ejecución 50475022330.
