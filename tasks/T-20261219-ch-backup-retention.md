---
id: T-20261219-ch-backup-retention
status: done
phase: Fase 1 (F8, operación en producción)
review: human
files:
  - k8s/87-backup.yaml
  - deploy/helm/memtrace/templates/87-backup.yaml
approved_by: Marta
approved_on: 2026-12-19
fingerprint: 7b1e35eddc28
sessions: 81e9de8b-3092-4f74-b229-a8b75bfe3548
accepted_by: Marta
accepted_on: 2026-12-19
---
# El backup de ClickHouse termina en error al caducar copias antiguas

## Request
"Prueba todo, sé autónomo" sobre lo que queda de F8. La prueba encontró un fallo real.

## Clarifications
- Q: ¿Cómo se arregla el borrado de copias antiguas? | A: decidido por Claude por mandato de autonomía de Marta ("sé autónomo, solo dime en lo que realmente me necesites"); se confirma al aprobar | by: Marta

## Target shape
Evidencia (`make backup` en el clúster local, 2026-12-19): la copia se crea y se sube bien (`OK: clickhouse-20261219T180253Z`), pero el último paso del CronJob, `find /backups/clickhouse ... -exec rm -rf {} +`, falla con `Permission denied` y el Job queda en `Failed`. Causa: las copias pertenecen al usuario 101 (el de ClickHouse, modo 755) y el contenedor `curlimages/curl` corre con otro usuario. Consecuencias: ninguna copia caduca nunca (hay 12 en el volumen) y cada noche el Job se reporta como fallido aunque la copia esté bien.

Cambio, igual en Kustomize y Helm (deben coincidir):

```yaml
containers:
  - name: backup
    image: curlimages/curl:8.9.1
    securityContext:
      runAsUser: 0   # las copias mezclan ficheros de 101 y de root
```

Corrección (misma sesión): con `runAsUser: 101` no basta. Cada copia contiene entradas de root (19 de 400 en la última, creadas por el sidecar `clickhouse-backup`, que corre como root) y el 101 no puede borrarlas; el Job «pasaba» solo porque el borrado parcial reiniciaba la fecha de la carpeta y `find -mtime` la saltaba. Con `runAsUser: 0` el Job termina en un solo pod y las copias antiguas se borran (probado en el clúster local).

## Decisions
- Ejecutar el contenedor de la copia como root (solo este contenedor, solo en este CronJob) en lugar de aflojar permisos del volumen o ignorar el error con `|| true`: el borrado funciona de verdad y un fallo real sigue haciendo fallar el Job. Alternativa descartada: pedir al sidecar que borre por su API, más cambios para el mismo efecto (supuesto, ver Assumptions).

## Acceptance criteria
- [x] El Job de copia de ClickHouse termina en `Complete` con un solo pod y las copias caducadas desaparecen del volumen | evidence: `kubectl create job --from=cronjob/clickhouse-backup`: pod `Completed`, la copia `20261017T183120Z` desaparece de la lista
- [x] `python3 scripts/check-helm-parity.py` y `helm lint deploy/helm/memtrace` pasan | evidence: «OK: el chart coincide con Kustomize (96 objetos de Kustomize, 94 del chart)» y «0 chart(s) failed»
- [x] `make restore-test` sigue en OK | evidence: «OK: copia restaurada»

## Assumptions
- [x] Root en este contenedor es aceptable: el Job solo habla con ClickHouse por HTTP y toca el volumen de copias, y el sidecar que escribe las copias ya es root | confirmed: Marta 2026-12-19
- [x] Las dos copias de octubre que quedan (`20261030T0259*`) caducarán solas a los 7 días, porque su fecha se reinició con los borrados parciales | confirmed: Marta 2026-12-19
- [x] Con S3 (`backup-s3`) el cambio es inocuo: la caducidad la decide el bucket y el `find` no encuentra nada | confirmed: Marta 2026-12-19

## Next step
Marta aprueba con `/approve T-20261219-ch-backup-retention` (toca `k8s/` y `deploy/`, siempre revisión humana).

## History
- 2026-12-19: creada tras la prueba de F8.
