---
id: T-20261216-ghcr-images
status: done
phase: F8 Operación en producción (imágenes publicadas)
review: human
files:
  - .github/workflows/publish-images.yml
  - deploy/helm/memtrace/values.yaml
  - deploy/helm/memtrace/templates/
  - deploy/helm/memtrace/Chart.yaml
  - deploy/helm/memtrace/README.md
  - scripts/check-helm-parity.py
  - docs-site/platform/operations.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: cf7e57ee2a9c
sessions: 08f009f7-266f-4458-ad13-d3942f21a616
accepted_by: Marta
accepted_on: 2026-12-16
---
# Publicar las imágenes de MemTrace en GHCR

## Request
"Vamos a empezar con el 1" (imágenes publicadas) y "ok" a GHCR. Que alguien pueda instalar el chart de Helm sin construir
las imágenes: un workflow publica las imágenes en GitHub Container Registry y el chart las usa por defecto.

## Clarifications
- Q: ¿Qué registro, GHCR o Docker Hub? | A: GHCR (Recomendado) | by: Marta
- Q: ¿Qué imágenes publicamos? (api, ingest, dashboard, docs, model-pricing, model-quality, mem, mem-discovery) | A: Las 8 (Recomendado) | by: Marta
- Q: ¿Qué tag dispara la publicación? | A: Los v* de plataforma; los sdk-ts-v* no (Recomendado) | by: Marta
- Q: ¿Para qué arquitecturas? | A: amd64 y arm64 (Recomendado) | by: Marta
- Q: ¿Qué tag usan por defecto las imágenes en values.yaml? | A: La versión del chart (appVersion) (Recomendado) | by: Marta

## Target shape
Al crear el tag `v0.5.0`, el workflow `.github/workflows/publish-images.yml` construye en paralelo (matriz) y publica:

```
ghcr.io/martia-es/memtrace/api:0.5.0            (y :latest)
ghcr.io/martia-es/memtrace/ingest
ghcr.io/martia-es/memtrace/dashboard
ghcr.io/martia-es/memtrace/docs
ghcr.io/martia-es/memtrace/model-pricing
ghcr.io/martia-es/memtrace/model-quality
ghcr.io/martia-es/memtrace/mem
ghcr.io/martia-es/memtrace/mem-discovery
ghcr.io/martia-es/memtrace/topic-extraction     (novena: el chart la usa)
```

Cada una en linux/amd64 y linux/arm64, con el contexto y el `--target` que ya usa el Makefile. Se autentica con `GITHUB_TOKEN`.

`values.yaml`, antes y después:

```yaml
# antes                              # después
api:                                 api:
  repository: memtrace/api             repository: ghcr.io/martia-es/memtrace/api
  tag: dev                             tag: ""        # vacío = appVersion del chart
```

`memtrace.image` usa `.tag` o, si está vacío, `.Chart.AppVersion`. `Chart.yaml` pasa `appVersion` de `"dev"` a la versión
de plataforma al publicar. `make up` (Kustomize) no cambia: sigue con `memtrace/*:dev`.

## Decisions
- Las imágenes propias del chart se publican con el nombre `ghcr.io/martia-es/memtrace/<nombre>` (GHCR; Marta).
- Se añade `topic-extraction` como novena imagen: el chart la despliega y sin ella el chart no funciona completo. (Supuesto, abajo.)
- El chart deja de usar `dev` en las imágenes propias; `make up` sigue en Kustomize con `dev`. Como el chequeo de paridad
  Helm/Kustomize compara imágenes, el script pasa a ignorar registro y tag de las imágenes `memtrace/*` y compara solo el nombre.
- Para que `tag: ""` use la appVersion, el helper `memtrace.image` necesita la raíz de Helm (`$.Chart.AppVersion`), que hoy no recibe: sus 34 llamadas pasan a `include "memtrace.image" (dict "image" .Values.images.x "root" $)`. Cambio mecánico en `templates/`, que no estaba en `files` (ampliado; requiere nueva aprobación).
- Contexto de build de cada imagen = el de `make images` (dashboard: `-f dashboard/Dockerfile .`; topic-extraction: `analytics/`).

## Acceptance criteria
- [x] El workflow se dispara con tags `v*` y no con `sdk-ts-v*` | evidence: filtro `v[0-9]*` en `publish-images.yml`; `sdk-ts-v0.4.0` no empieza por `v`
- [x] Publica las 9 imágenes, amd64 y arm64, con tag de versión y `latest` | evidence: matriz de 9 entradas, `platforms: linux/amd64,linux/arm64`, `latest` solo en tags (la ejecución real queda en el plan de pruebas: necesita el workflow en main)
- [x] `helm template` con valores por defecto renderiza `ghcr.io/martia-es/memtrace/*:<appVersion>` | evidence: `helm template m deploy/helm/memtrace` da las 9 imágenes `ghcr.io/martia-es/memtrace/*:0.5.0`; `helm lint` sin fallos
- [x] `scripts/check-helm-parity.py` sigue pasando | evidence: `OK: el chart coincide con Kustomize (95 objetos de Kustomize, 93 del chart)`
- [x] Una ejecución real del workflow (workflow_dispatch, sin `latest`) construye las 9 sin error | evidence: `gh workflow run publish-images.yml --ref main`, ejecución 49858060638: conclusión success, 9 jobs de imagen + la comprobación del tag
- [x] `docs-site/platform/operations.md` explica de dónde salen las imágenes y cómo fijar versión o usar tu registro | evidence: sección «Install with Helm» reescrita; `check-md-links.py` OK

## Assumptions
- [x] Se publica también `topic-extraction` (novena imagen), aunque dijiste 8: el chart la necesita. | confirmed: Marta 2026-12-16
- [x] `appVersion` pasa a `0.5.0` (siguiente versión; hay que subirla antes de etiquetar cada versión y el workflow lo comprueba). | confirmed: Marta 2026-12-16
- [x] El propietario del registro es `martia-es` (el remoto de git); el paquete se debe marcar público a mano la primera vez. | confirmed: Marta 2026-12-16
- [x] `latest` solo se etiqueta en tags de versión, nunca en ejecuciones manuales. | confirmed: Marta 2026-12-16
- [x] No se firman las imágenes ni se generan SBOM en esta tarea (queda en el backlog). | confirmed: Marta 2026-12-16

## Next step
Validar con el plan de pruebas; después `/confirm`, `/accept` y merge. Tras el merge: lanzar el workflow a mano y marcar los paquetes como públicos.

## History
- 2026-12-16 construido: workflow, values, helper con appVersion, script de paridad y docs. Verificado con helm 3.16.2 local.
- 2026-12-16 se amplía `files` a `deploy/helm/memtrace/templates/` (el helper de imágenes necesita la raíz de Helm para leer appVersion); vuelve a definición.
- 2026-12-16 definición creada en el worktree `.worktrees/ghcr-images` (rama `feat/ghcr-images`).
