---
id: T-20261214-backlog-report-performance
status: done
phase: Dashboard UX
files:
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 2971631acc10
sessions: 06b81b37-377c-4a0e-9d6f-742a30797401
accepted_by: Marta
accepted_on: 2026-12-14
---
# Apuntar en el backlog el rendimiento de los informes

## Request
Marta, tras preguntar cómo escalan los informes, y ante la oferta de apuntarlo en `docs/backlog.md`: «hazlo».

## Clarifications
- none: es una nota en un solo documento, sin cambio de comportamiento ni alternativas que elegir.

## Target shape
Fila nueva en la tabla «3. Mejoras sobre lo ya construido» de `docs/backlog.md`:

| M17 | [ ] | Informes | Rendimiento: las gráficas consultan los spans al momento, sin precálculo ni caché (una tarjeta de número son tres consultas). Revisar si un informe tarda más de 2-3 s o con millones de spans: medir con datos generados, después caché corta en la API y totales por hora | B | M |

## Decisions
- Prioridad B y esfuerzo M (supuesto).

## Acceptance criteria
- [x] La fila M17 aparece en `docs/backlog.md` y `python3 scripts/check-md-links.py` pasa | evidence: fila en la tabla 3 tras M16; check-md-links OK

## Assumptions
- [x] Prioridad B, esfuerzo M | confirmed: Marta 2026-12-14

## Next step
Marta confirma el supuesto y acepta.

## History
