---
id: T-20261217-helm-ha-profile
status: done
phase: F8 Operación en producción (alta disponibilidad, parte sin estado)
review: human
files:
  - deploy/helm/memtrace/values.yaml
  - deploy/helm/memtrace/templates/
  - deploy/helm/memtrace/README.md
  - .github/workflows/helm-chart.yml
  - docs-site/platform/operations.md
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-17
fingerprint: 3ad6e9fd2e10
sessions: 08f009f7-266f-4458-ad13-d3942f21a616
accepted_by: Marta
accepted_on: 2026-12-17
---
# Perfil de alta disponibilidad en el chart de Helm (parte sin estado)

## Request
Último punto de la lista para que una empresa use el proyecto: alta disponibilidad (réplicas). "Si" a empezar a plantearla.

## Clarifications
- Q: ¿Hasta dónde llega «alta disponibilidad» en esta fase? | A: Solo la parte sin estado (Recomendado): réplicas, PodDisruptionBudget y reparto entre nodos en api, dashboard, docs y Collectors; para las bases de datos, la guía recomienda las gestionadas (el chart ya admite bases externas); sin ADR | by: Marta
- Q: ¿Cómo deben venir las réplicas por defecto en el chart? | A: Valores de desarrollo y perfil ha (Recomendado): el chart sigue en 1 réplica por defecto y añade `profile: ha` que sube todo a 2-3 réplicas con PodDisruptionBudget | by: Marta

## Target shape
Quien instala en producción activa una sola opción:

```yaml
# my-values.yaml
profile: ha          # default: "" (desarrollo, igual que Kustomize)
```

Con `profile: ha` el chart cambia (los valores se pueden sobreescribir uno a uno):

| Pieza | Por defecto | `profile: ha` |
|---|---|---|
| api | 1 | 2 |
| dashboard | 1 | 2 |
| docs | 1 | 2 |
| ingest | 2 | 3 |
| Collector de entrada | 1 | 2 |
| Collector de escritura | 1 | 2 |
| Kafka | `broker.replicas` (1) | **sin cambio**: se fija con `broker.replicas: 3` como hasta ahora |

Y para cada pieza con más de 1 réplica, solo en `ha`:
- un `PodDisruptionBudget` (`maxUnavailable: 1`), como ya tiene Kafka;
- reparto preferente entre nodos (`podAntiAffinity` preferida por `kubernetes.io/hostname`), sin impedir arrancar en un solo nodo.

Valores nuevos (con el perfil vacío todo queda como hoy: la paridad con Kustomize no cambia):

```yaml
profile: ""
replicas: { api: ~, dashboard: ~, docs: ~, ingest: ~, entryCollector: ~, writer: ~ }   # ~ = lo que dice el perfil
```

Las bases de datos (ClickHouse y Postgres) siguen en 1 réplica. `operations.md` explica que, para alta disponibilidad de datos, se
usan las bases gestionadas (`externalDatabase`, ya soportado). El job `install` de `helm-chart.yml` pasa también con `profile: ha`.

## Decisions
- Sin ADR: sigue el patrón existente (PodDisruptionBudget y afinidad de Kafka, `autoscaling`, bases externas), no cambia el almacén ni un contrato público (Marta eligió la parte sin estado).
- Perfil `ha` en vez de cambiar los valores por defecto: `make up` y `helm install` en clústeres pequeños siguen igual (Marta).
- Las bases de datos replicadas dentro del chart quedan fuera de esta fase y se anotan en el backlog.
- Si `autoscaling.enabled` está activo, el HPA/KEDA manda sobre `replicas` (supuesto: el chart ya lo hace así para ingest).

## Acceptance criteria
- [x] `helm template` sin `profile` sigue coincidiendo con Kustomize (`check-helm-parity.py` OK) | evidence: `OK: el chart coincide con Kustomize (95 objetos de Kustomize, 93 del chart)`; ejecución 50017217915, job «Chart matches Kustomize»: success
- [x] `helm template --set profile=ha` da las réplicas de la tabla y un PodDisruptionBudget por pieza | evidence: api 2, dashboard 2, docs 2, otel-collector 2, otel-collector-writer 2, ingest 3, todas con afinidad y 6 PodDisruptionBudget (`maxUnavailable: 1`)
- [x] `helm install --dry-run=server --set profile=ha` pasa en CI (kind) y kubeconform valida el render | evidence: ejecución 50017217915, job «Chart is valid and installs (dry run)»: success; en local, kubeconform con `profile=ha`: `Valid: 71, Invalid: 0`
- [x] Un valor puesto a mano (`replicas.api: 4`) gana sobre el perfil | evidence: `--set profile=ha --set replicas.api=4 --set replicas.docs=1` da api 4 y docs 1, y docs sin PodDisruptionBudget (con una réplica bloquearía el drenaje); un `profile` distinto de `""`/`ha` falla con mensaje claro
- [x] `operations.md` explica el perfil, qué réplicas da y que las bases de datos se recomiendan gestionadas; el backlog lo recoge | evidence: sección «High availability» nueva; F8 del backlog actualizado; `check-md-links.py` OK

## Assumptions
- [x] La API y el dashboard no guardan estado en el pod (sesión por JWT con `AUTH_SECRET` compartido): se pueden replicar sin sticky sessions. Se comprobó que la API no usa temporizadores propios; no se probó con carga real. | confirmed: Marta 2026-12-17
- [x] 2 réplicas (3 en ingest) es el mínimo útil; el número exacto se ajusta con los valores. | confirmed: Marta 2026-12-17
- [x] Sin probar en un clúster de varios nodos (CI usa un kind de un nodo): el reparto entre nodos es preferente, no obligatorio. | confirmed: Marta 2026-12-17

## Next step
Esperar `/approve T-20261217-helm-ha-profile` (toca `deploy/` y `.github/`).

## History
- 2026-12-17 definición creada (worktree `.worktrees/helm-ha`, rama `feat/helm-ha-profile`).
