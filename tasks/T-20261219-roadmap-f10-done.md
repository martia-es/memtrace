---
id: T-20261219-roadmap-f10-done
status: done
phase: Fase 1
files:
  - docs/roadmap.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: a214fcbefe1a
sessions: 81e9de8b-3092-4f74-b229-a8b75bfe3548
accepted_by: Marta
accepted_on: 2026-12-19
---
# Marcar F10 (ingesta resiliente a escala) como hecha en el roadmap

## Request
"F10 marcalo como listo entonces". El roadmap lo tiene como `[~]` y «Decididos, sin implementar»; el backlog (F10) ya lo da por hecho.

## Clarifications
- none: un solo fichero de documentación, sin cambio de comportamiento ni de contrato; la petición es explícita y el estado real ya consta en docs/backlog.md.

## Target shape
Línea 105 de `docs/roadmap.md`: `- [~]` pasa a `- [x]` y se sustituye «Decididos, sin implementar» por lo hecho (servicio `ingest`, Prometheus/Grafana, Kafka entre dos Collectors, deduplicación, prueba de caos con 3 nodos y autoescalado), coherente con el backlog.

## Decisions
- Redactar el texto a partir de la fila F10 de `docs/backlog.md` (petición de Marta).

## Acceptance criteria
- [x] La línea de F10 en el roadmap está en `[x]` y ya no dice «sin implementar» | evidence: `git diff` muestra solo la línea 105 cambiada
- [x] `python3 scripts/check-md-links.py` pasa | evidence: «OK: 279 Markdown files, no broken relative links»

## Assumptions
- none

## Next step
Editar la línea 105 del roadmap.

## History
- 2026-12-19: creada.
