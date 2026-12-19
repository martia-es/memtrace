---
id: T-20261219-restore-price-lookup
status: done
phase: Fase 1 (F8, operación en producción)
review: human
files:
  - k8s/87-backup.yaml
  - deploy/helm/memtrace/templates/87-backup.yaml
  - docs-site/platform/operations.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: 91b24b580735
sessions: 81e9de8b-3092-4f74-b229-a8b75bfe3548
accepted_by: Marta
accepted_on: 2026-12-19
---
# Restaurar ClickHouse deja vacía la tabla de precios (`model_price_lookup`)

## Request
«Investiga lo de model_price_lookup» (en el `restore-test` salía 0 filas en la copia frente a 7.108 reales) y, al explicar la causa, «Si» a abrir una tarea con las dos mejoras.

## Clarifications
- Q: ¿Qué pasa con `model_price_lookup` en la copia? | A: sin pregunta: es una tabla de motor `Join` (migración 022) y `clickhouse-backup` solo guarda los datos de la familia MergeTree; de las demás copia solo la estructura. Se rellena desde la vista `model_price_lookup_source` (sobre `model_pricing`, que sí está en la copia) | by: Marta (conclusión de la investigación, que ella aceptó con «Si»)
- Q: ¿Abro una tarea para documentar el paso y avisarlo en `restore-test`? | A: «Si» | by: Marta
- Q: Detalles menores (texto exacto del aviso) | A: decididos por Claude por el mandato «sé autónomo»; quedan en Assumptions | by: Marta

## Target shape
`make restore-test`, hoy:

```
model_price_lookup                                0       7108
```

después (la tabla de motor Join se marca como esperada, no como fallo):

```
model_price_lookup                                0       7108   (motor Join: no se copia; se reconstruye desde model_pricing)
```

Guía «Restore for real» (`docs-site/platform/operations.md`), un paso nuevo tras restaurar ClickHouse:

```sql
INSERT INTO memtrace.model_price_lookup SELECT * FROM memtrace.model_price_lookup_source;
```

con la advertencia de que sin él los spans nuevos se insertan con coste 0 hasta el siguiente `make pricing-sync`.

## Decisions
- No se cambia el motor de la tabla ni la migración: el `Join` en memoria es lo que hace barato el cálculo del coste al insertar (ADR de precios); la copia no es el sitio donde arreglarlo.
- `restore-test` solo avisa, no falla: que esa tabla salga vacía es lo esperado.
- Sin ADR: no es una decisión de arquitectura, es una nota de operación.

## Acceptance criteria
- [x] `make restore-test` marca `model_price_lookup` como «motor Join, se reconstruye» y sigue terminando en «OK: copia restaurada» | evidence: `make restore-test` en el clúster (con el CronJob aplicado desde esta rama): «model_price_lookup 0 7108 (motor Join: no se copia, se reconstruye)» y «OK: copia restaurada (…)» en Postgres y ClickHouse
- [x] La guía «Restore for real» incluye el paso `INSERT … SELECT` y explica por qué | evidence: `docs-site/platform/operations.md` (aviso en «Prove a backup works» y paso tras restaurar ClickHouse); el mismo `INSERT … SELECT` lo hace `analytics/model_pricing/.../clickhouse_client.py:73`, por eso `make pricing-sync` también la rellena
- [x] `python3 scripts/check-helm-parity.py` y `python3 scripts/check-md-links.py` pasan | evidence: «OK: el chart coincide con Kustomize (96 objetos de Kustomize, 94 del chart)»; «OK: 284 Markdown files, no broken relative links»

## Assumptions
- [x] El aviso se detecta por el motor (`engine = 'Join'` en `system.tables`), no por el nombre de la tabla, para cubrir otras tablas Join futuras | confirmed: Marta 2026-12-19
- [x] No se prueba una restauración completa sobre el clúster real (no se toca `memtrace`); basta `restore-test`, que usa una base temporal | confirmed: Marta 2026-12-19

## Next step
Marta valida con el plan de pruebas, `/confirm` y `/accept`; después se fusiona a main sin subirla.

## History
- 2026-12-19: creada.
