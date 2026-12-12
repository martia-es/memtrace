---
id: T-20261212-api-cpu-limit
status: done
phase: Dashboard UX
review: human
files:
  - k8s/50-api.yaml
  - deploy/helm/memtrace/values.yaml
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 9f0a77b00156
sessions: 22e5400e-2646-4c21-a1a4-20cecf08720d
accepted_by: Marta
accepted_on: 2026-12-12
---
# Raise the API CPU limit so the overview reload is not throttled

## Request
«cuando hago un f5 tarda mucho», «para los pocos datos que tenemos me parece que tarda demasiado».

## Clarifications
- Q: Propongo, en este orden: 1) subir el tope de la API de 0,5 a 2 núcleos (en `k8s/` y Helm) y medir otra vez; 2) después, quitar las peticiones repetidas. ¿Empiezo por el 1? | A: ok hazlo | by: Marta

## Target shape
`k8s/50-api.yaml` y `resources.api` en `deploy/helm/memtrace/values.yaml`:

```yaml
limits:
  cpu: "2"        # antes 500m
  memory: 512Mi   # sin cambios
requests:         # sin cambios
  cpu: 50m
  memory: 128Mi
```

Medida de partida (F5 en overview, ventana de 23 s): 43 de 79 periodos frenados (54 %), 3,5 s de espera acumulada.

## Decisions
- Solo cambia el límite de CPU de la API (clarificación 1). Las peticiones repetidas quedan para otra tarea.

## Acceptance criteria
- [x] `python3 scripts/check-helm-parity.py` pasa | evidence: PR #34, «Chart matches Kustomize» pass
- [x] El pod `api` desplegado tiene límite de CPU 2 y está `Ready` | evidence: `kubectl get deploy api` → limits cpu 2; rollout completado, 1/1 Running
- [x] Tras un F5 en overview, los periodos frenados de la API bajan de forma clara respecto al 54 % | evidence: tras F5 (20:49 UTC, 48 peticiones en 60 s): nr_throttled 0 de 114 periodos
- [x] Marta nota si la recarga va más rápida | evidence: Marta: «la sigo viendo un poco lenta»; la causa restante es el cálculo de `/model-quality/pending` (otra tarea). Marta dio el ok a fusionar

## Assumptions
- [x] No se actualiza `docs-site/`: es un ajuste de recursos que no cambia el uso de la librería ni de la herramienta | confirmed: Marta 2026-12-12
- [x] El despliegue local se hace antes de fusionar con `kubectl set resources` (solo el límite): aplicar `k8s/50-api.yaml` suelto cambiaría los nombres de los secrets | confirmed: Marta 2026-12-12

## Next step
Ficheros editados y límite aplicado (20:48 UTC). F5 medido sin frenazos; falta que Marta diga si lo nota y que valide. `check-helm-parity.py` no se pudo ejecutar en local (no hay `helm`); lo pasa el CI.

## History
- 2026-12-12: definida.
