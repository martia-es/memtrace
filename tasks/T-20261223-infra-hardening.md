---
id: T-20261223-infra-hardening
status: done
phase: Phase 1.96 (security, ADR-087 P1)
review: human
files:
  - k8s/
  - deploy/helm/memtrace/
  - dashboard/nginx/
  - docs-site/nginx/
  - docs-site/platform/operations.md
  - docs-site/platform/deploy-setup.md
  - docs/adrs/cybersecurity/adr-090-network-segmentation-and-collector-access.md
  - docs/adrs/README.md
  - docs/security-pending.md
  - docs/roadmap.md
  - scripts/check-helm-parity.py
  - Makefile
  - README.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 6ebb92275507
sessions: 5f58af32-d389-475e-84d9-6d82d23b5b3a
accepted_by: Marta
accepted_on: 2026-12-23
---
# Endurecimiento de infraestructura

## Request
"En la parte de infraestructura: TLS y HSTS, Cifrado en reposo, Pods de las bases de datos, Jobs con cuenta admin de ClickHouse. Vamos a por esto pero dime como se resuelve". Tras la explicación: "Si".

## Clarifications
- Q: ¿Cómo repartimos los usuarios de ClickHouse de los 7 jobs? | A: Por tipo (Recomendado) | by: Marta
- Q: Ingress de Helm sin certificado, ¿qué hacemos? | A: Fallar (Recomendado) | by: Marta
- Q: ¿Hay que conservar los datos de los discos ya creados? | A: Conservar (Recomendado) | by: Marta
- Q: ¿Solo bases de datos o además Pod Security en el namespace? | A: Solo bases de datos (Recomendado) | by: Marta
- Q: El job de health (82) solo lee, ¿lo pasamos a `api_reader`? | A: Sí, api_reader (Recomendado) | by: Marta

## Target shape
Usuarios de ClickHouse (creados en el Job de migraciones, permisos según las consultas de cada worker, en `k8s/` y Helm):

| Usuario | Jobs |
|---|---|
| `sync_worker` | 81 precios, 86 calidad |
| `maintenance_worker` | 85 backfill, 88 deduplicado, 89 mantenimiento |
| `rollup_worker` | 92 totales del overview |
| `api_reader` (ya existe, solo lectura) | 82 health |

Ningún job usa `default`. Siguen con él: el Job de migraciones, el propio servidor y el sidecar de copias.

Pods de ClickHouse (y sidecar) y Postgres:

    securityContext: runAsNonRoot, usuario propio, fsGroup, seccomp RuntimeDefault
    contenedor: allowPrivilegeEscalation: false, capabilities drop ALL, readOnlyRootFilesystem: true
    escritura: solo datos, copias, logs y temporales

Los permisos de discos existentes se ajustan al arrancar, sin borrar datos.

TLS en Helm:

    ingress.enabled=true sin tls.secretName  -> la instalación falla con un mensaje claro
    ingress.tls.allowInsecure=true           -> instala (el TLS lo termina un balanceador)
    respuestas servidas por HTTPS            -> cabecera Strict-Transport-Security

En local (kind) se sigue con HTTP.

Cifrado en reposo: no se implementa en la aplicación. Se documenta (StorageClass cifrada en `storage.className`, cifrado del bucket S3 de copias) y `NOTES.txt` lo recuerda.

## Decisions
- 3 usuarios por tipo de trabajo (clarificación 1).
- La instalación con Ingress sin certificado falla salvo `allowInsecure` (clarificación 2).
- Los datos existentes se conservan (clarificación 3).
- Sin Pod Security en el namespace (clarificación 4). El TLS entre pods queda fuera, como se dijo al explicar la solución.
- Se amplía el ADR-090, sin crear otro.

## Acceptance criteria
- [x] Los 7 jobs terminan bien en kind con su usuario y ninguno usa `default` | evidence: jobs lanzados a mano en kind, todos Complete (maintain tras añadir `SELECT ON system.parts`). Las escrituras que en kind no tenían trabajo (backfill, deduplicado con intercambio de tablas, rollup, precios con relleno de coste, compactación y borrado de la tabla anterior) se ejecutaron en un ClickHouse 24.3 desechable: todas correctas y ningún ACCESS_DENIED
- [x] Cada usuario nuevo recibe "not enough privileges" en una operación fuera de su trabajo | evidence: SELECT de sync_worker en eval_items, rollup_worker en model_pricing y maintenance_worker en system.users, denegados los tres
- [x] ClickHouse y Postgres arrancan sin root y con raíz de solo lectura, conservando los datos previos | evidence: uid 101 y 70, `touch /etc/x` da "Read-only file system", 302868 spans y 17 experimentos antes y después
- [x] Copia y restauración (`make backup`, `make restore-test`) funcionan | evidence: jobs backup-now, backup-now-ch, restore-test y restore-test-ch Complete
- [x] `helm template` falla con Ingress sin certificado y funciona con certificado o `allowInsecure` | evidence: error "ingress.enabled necesita TLS"; los otros dos renderizan
- [x] HSTS aparece en una respuesta HTTPS y no en HTTP local | evidence: nginx con la configuración de dashboard y docs; cabecera solo con `X-Forwarded-Proto: https` (HTTPS simulado con la cabecera, sin Ingress real)
- [x] `check-helm-parity.py` y `check-md-links.py` pasan | evidence: ambos OK; además `tests/k8s-security.test.ts` 35/35
- [x] Documentación (operations, ADR-090, security-pending, roadmap) actualizada | evidence: diff de la rama

## Assumptions
- [x] `maintenance_worker` puede leer, escribir y cambiar tablas en todo `memtrace` (no tabla a tabla) y leer `system.parts` | confirmed: Marta 2026-12-23
- [x] `sync_worker` puede leer y actualizar `otel_traces`, porque rellena costes | confirmed: Marta 2026-12-23
- [x] Un init container corre como root (solo CHOWN, DAC_OVERRIDE, FOWNER) para corregir el propietario de discos antiguos | confirmed: Marta 2026-12-23
- [x] HSTS de un año, sin `includeSubDomains`, y solo si llega `X-Forwarded-Proto: https` | confirmed: Marta 2026-12-23
- [x] No se revisaron las cookies `Secure` de la sesión (se mencionó en la explicación, no está en la tarea) | confirmed: Marta 2026-12-23

## Next step
Marta valida el plan de pruebas, `/confirm` y `/accept`; después, fusión a main.

## History
- 2026-12-23: definición.
- 2026-12-23: construida y verificada en kind.
