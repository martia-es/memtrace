---
id: T-20261224-backlog-m21-orjson
status: done
phase: Fase 1
files:
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: bca1e05c973c
sessions: 3d5fc439-4937-4d0c-9a54-c1a0015468b3
accepted_by: Marta
accepted_on: 2026-12-24
---
# Marcar M21 (orjson) como hecho

## Request
Marta, ante «¿Lo marco como hecho?» sobre M21: «Sii».

## Clarifications
- none: un solo fichero de documentación, sin cambio de comportamiento ni alternativas

## Target shape
En `docs/backlog.md`, la fila M21 pasa de `[ ]` a `[x]`: «Hecho: al actualizar `langsmith` (1c90bed0) `orjson` salió de `uv.lock`; las 4 alertas de Dependabot figuran como corregidas».

## Decisions
- La fila se conserva marcada, como pide la leyenda del backlog.

## Acceptance criteria
- [x] M21 aparece como `[x]` y `python3 scripts/check-md-links.py` pasa | evidence: fila editada en `docs/backlog.md`; script: `OK: 329 Markdown files, no broken relative links`

## Assumptions
- none

## Next step
Validación de Marta y fusión a main.

## History
