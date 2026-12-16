---
id: T-20261216-helm-ci-validation
status: done
phase: F8 Operación en producción (instalación verificable)
review: human
files:
  - .github/workflows/helm-chart.yml
  - docs/backlog.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: e32cc608eba5
sessions: 08f009f7-266f-4458-ad13-d3942f21a616
accepted_by: Marta
accepted_on: 2026-12-16
---
# Validar el chart de Helm contra Kubernetes en CI

## Request
"¿Está todo listo para que alguien pueda coger este proyecto y usarlo en su empresa?" → puntos 2 y 3 de la lista: renderizar el chart
completo en CI (incluido el CronJob de Mem) y probar que se instala en un kind limpio. "El resto hazlo tú."

## Clarifications
- Q: ¿Qué nivel de prueba de instalación quieres en CI? | A: Esquema + helm install --dry-run en kind (Recomendado) | by: Marta
- Q: ¿Cómo llevamos lo demás (umbrales de carga, alta disponibilidad, firma/SBOM)? | A: Ahora solo CI del chart y firma/SBOM; umbrales y HA quedan para cuando haya datos y una fase propia | by: Marta

## Target shape
`.github/workflows/helm-chart.yml` gana un job `install` que corre en cada PR que toca el chart:

```
helm template  →  kubeconform (valida cada manifiesto contra el esquema de Kubernetes, incluidos mem-episodes y mem-discovery)
kind efímero   →  helm install --dry-run=server  (el API real valida y resuelve los lookup de Secrets)
```

Sin descargar imágenes ni arrancar pods: unos 3 minutos. El job `parity` existente no cambia (ya cubre el CronJob de Mem: está en
`k8s/90-mem-episodes.yaml` y en el chart). En `docs/backlog.md` se quita de F8 el pendiente "renderizar el chart en CI".

## Decisions
- Instalación en seco, no completa: una completa necesita ClickHouse + Kafka y las imágenes de cada tag, y es lenta para un runner gratuito (Marta).
- kubeconform con `-strict` y `-ignore-missing-schemas`: el chart no usa CRDs; si aparece alguno, no rompe CI sin aviso (supuesto).

## Acceptance criteria
- [x] El job falla si un manifiesto del chart no cumple el esquema (probado con un cambio roto a propósito) | evidence: en local, quitando `schedule` de los CronJob, kubeconform da `Valid: 51, Invalid: 14`
- [x] El job pasa con el chart actual, con el CronJob de Mem incluido | evidence: `helm template` incluye mem-episodes y mem-discovery; `Valid: 65, Invalid: 0`; ejecución 49875171241 en la rama: success
- [x] `helm install --dry-run=server` contra kind termina sin error | evidence: ejecución 49875171241, job «Chart is valid and installs (dry run)»: success
- [x] `docs/backlog.md` refleja lo hecho y lo que queda | evidence: F8 añade el punto (4) y se quita el pendiente de renderizar el chart en CI

## Assumptions
- [x] kubeconform y kind se instalan con acciones o binarios fijados por versión (azure/setup-helm ya se usa; helm/kind-action). | confirmed: Marta 2026-12-16
- [x] La versión de Kubernetes de kind es la estable por defecto de la acción. | confirmed: Marta 2026-12-16

## Next step
Esperar `/approve T-20261216-helm-ci-validation` (toca `.github/`).

## History
- 2026-12-16 definición creada (worktree `.worktrees/helm-validation`, rama `ci/helm-validation`).
