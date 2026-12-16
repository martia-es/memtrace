---
id: T-20261216-image-signing
status: done
phase: F8 Operación en producción (cadena de suministro)
review: human
files:
  - .github/workflows/publish-images.yml
  - docs-site/platform/operations.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 640e57b11c99
sessions: 08f009f7-266f-4458-ad13-d3942f21a616
accepted_by: Marta
accepted_on: 2026-12-16
---
# Firmar las imágenes y adjuntar su SBOM

## Request
Punto 6 de la lista: firma de imágenes y SBOM, que quedaron en el backlog al publicar en GHCR. "El resto hazlo tú."

## Clarifications
- Q: ¿Cómo firmamos las imágenes publicadas en GHCR? | A: cosign sin claves (Recomendado) | by: Marta
- Q: ¿Qué formato de SBOM y dónde va? | A: SPDX adjunto a la imagen (Recomendado) | by: Marta
- Q: ¿Cómo llevamos lo demás? | A: Ahora solo CI del chart y firma/SBOM | by: Marta

## Target shape
En `publish-images.yml`, el job de cada imagen añade:

```yaml
permissions: { contents: read, packages: write, id-token: write }   # id-token: identidad OIDC para firmar
- uses: docker/build-push-action@v6
  with: { sbom: true, provenance: mode=max, ... }                    # SPDX + procedencia como atestaciones
- uses: sigstore/cosign-installer@v3
- run: cosign sign --yes ghcr.io/…/<imagen>@<digest>                 # firma por digest, sin claves
```

Quien use las imágenes puede comprobarlas:

```bash
cosign verify ghcr.io/martia-es/memtrace/api:0.5.0 \
  --certificate-identity-regexp 'https://github.com/martia-es/memtrace/.github/workflows/publish-images.yml@.*' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

`operations.md` explica cómo verificar la firma y leer el SBOM.

## Decisions
- Se firma por digest (no por tag): todas las etiquetas de una imagen comparten firma (supuesto técnico).
- Las ejecuciones manuales (`manual-<sha>`) también se firman: así se prueba el camino completo antes de una versión.

## Acceptance criteria
- [x] Una ejecución real del workflow firma las 9 imágenes y `cosign verify` pasa con la identidad del workflow | evidence: ejecución 49876539009 (rama feat/image-signing): success, el paso «Sign the image» pasó en las 9; `cosign verify` de `api:manual-f4c9530` con la identidad de `publish-images.yml` OK (solo api verificada a mano)
- [x] Cada imagen lleva su SBOM SPDX como atestación | evidence: el índice de `api:manual-f4c9530` en GHCR tiene un manifiesto de atestación por plataforma (amd64 y arm64) con `https://spdx.dev/Document` y `https://slsa.dev/provenance/v1`
- [x] `operations.md` explica cómo verificar firma y SBOM | evidence: nueva sección «Check the images»; `check-md-links.py` OK (el comando `imagetools inspect --format` no lo pude ejecutar en local: mi buildx es antiguo)
- [x] `docs/backlog.md` quita el pendiente de firma/SBOM | evidence: F8 dice «firmadas con cosign sin claves y con SBOM SPDX»

## Assumptions
- [x] cosign-installer fijado por versión mayor (v3). | confirmed: Marta 2026-12-16
- [x] No se firma el chart de Helm (no se publica como OCI todavía). | confirmed: Marta 2026-12-16

## Next step
Esperar `/approve T-20261216-image-signing` (toca `.github/`). No choca con la otra tarea: es otro workflow.

## History
- 2026-12-16 definición creada (worktree `.worktrees/image-signing`, rama `feat/image-signing`).
