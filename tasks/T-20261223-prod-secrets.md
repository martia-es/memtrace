---
id: T-20261223-prod-secrets
status: done
phase: Phase 1.96 (security, ADR-087 P1)
review: human
files:
  - deploy/helm/memtrace/
  - api/src/
  - api/tests/
  - scripts/
  - Makefile
  - docs-site/platform/operations.md
  - docs/adrs/cybersecurity/adr-087-multi-tenant-security-baseline.md
  - docs/adrs/README.md
  - docs/security-pending.md
  - docs/roadmap.md
sessions: 5f58af32-d389-475e-84d9-6d82d23b5b3a
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 43c66ec52e0b
accepted_by: Marta
accepted_on: 2026-12-23
---
# Secretos reales en producción

## Request
"Nos falta la parte de los secrets": punto 1 del bloque 1 de seguridad. La propuesta fue guía y ejemplo con un gestor, rotación y que no se pueda usar en producción una contraseña de desarrollo.

## Clarifications
- Q: ¿Qué herramienta documentamos con ejemplo probado? | A: External Secrets (Recomendado) | by: Marta
- Q: Contraseña `dev-only` en una instalación Helm, ¿qué hacemos? | A: Fallar (Recomendado) | by: Marta
- Q: ¿Hasta dónde llega la rotación? | A: Reinicio ordenado (Recomendado) | by: Marta

## Target shape
Ejemplo de External Secrets en el chart, que se aplica aparte e instala con `secrets.create: false`:

    deploy/helm/memtrace/examples/external-secrets/
      secret-store.yaml        # almacén (AWS de ejemplo; comentado cómo cambiarlo)
      external-secrets.yaml    # un ExternalSecret por cada Secret de MemTrace

Contraseñas de desarrollo:

    helm install ... --set secrets.clickhouse.password=memtrace-dev-only   -> falla con un mensaje claro
    secretos creados por fuera con *-dev-only                              -> fallan los Jobs de migración, la API y la ingesta
    local (k8s/, make up, make demo)                                       -> igual que hoy

Rotación: comando documentado (script en `scripts/`) que, tras cambiar el secreto, relanza las migraciones de ClickHouse (ponen la contraseña nueva) y reinicia los pods en orden. Puede haber unos segundos de errores. La guía dice qué secretos necesitan pasos propios (contraseña de Postgres, `AUTH_SECRET`, token de ingesta).

## Decisions
- External Secrets, fallo ante `dev-only` y rotación con reinicio: clarificaciones 1 a 3.
- Sin rotación sin corte ni Sealed Secrets.

## Acceptance criteria
- [x] En un kind de pruebas, External Secrets con un almacén falso crea los Secret y MemTrace arranca con ellos | evidence: clúster desechable `memtrace-secrets`, ESO con proveedor `fake` y el ejemplo del chart; 5 ExternalSecret Ready, migraciones completas y pods de API, ingesta, Collectors y bases en marcha
- [x] Helm falla con una contraseña `dev-only` y funciona con las generadas | evidence: `helm template` con `--set secrets.clickhouse.password=memtrace-dev-only` falla con el mensaje; sin él, renderiza
- [x] Con un Secret externo `dev-only`, los Jobs de migración, la API y la ingesta fallan con un mensaje claro | evidence: en el kind, Jobs en Error y pods nuevos en CrashLoopBackOff nombrando las variables; los pods anteriores siguieron sirviendo
- [x] La rotación de las contraseñas de ClickHouse y del token de ingesta deja todo funcionando | evidence: `scripts/rotate-secrets.sh`: claves nuevas aceptadas y antiguas rechazadas (ClickHouse, Postgres, token), `health/ready` 200
- [x] `make up` en local no cambia | evidence: sin cambios en `k8s/` ni `Makefile`; sin `MEMTRACE_REJECT_DEV_SECRETS` no se comprueba nada (test unitario). No se ejecutó `make up`
- [x] Tests, `check-helm-parity.py` y `check-md-links.py` pasan | evidence: typecheck OK, 1511 tests (278 de integración omitidos), ambos scripts OK
- [x] Documentación (operations, ADR-087, security-pending, roadmap) actualizada | evidence: diff de la rama

## Assumptions
- [x] El paso a producción se marca con `MEMTRACE_REJECT_DEV_SECRETS`, que solo pone el chart; una instalación con `k8s/` no comprueba nada | confirmed: Marta 2026-12-23
- [x] Solo se rechazan los valores que terminan en `dev-only`; no se mide la fortaleza de otras contraseñas | confirmed: Marta 2026-12-23
- [x] El rechazo cubre API, ingesta y Jobs de migración; los demás pods dependen de que las migraciones pasen | confirmed: Marta 2026-12-23
- [x] El script de paridad ignora esa comprobación, que solo existe en Helm | confirmed: Marta 2026-12-23
- [x] El ejemplo usa AWS Secrets Manager como proveedor | confirmed: Marta 2026-12-23
- [x] La rotación reinicia ClickHouse y Postgres; las contraseñas de una base externa se cambian en el proveedor | confirmed: Marta 2026-12-23

## Next step
`/confirm` y `/accept` de Marta; después, fusionar (coincide con `feat/api-rate-limits` en `50-api.yaml`, operations, roadmap y security-pending).

## History
- 2026-12-23: definición.
- 2026-12-23: construida y probada en un kind desechable, ya borrado.
