---
id: T-20261219-mcp-rate-env
status: done
phase: Fase 1 (F13, MCP)
review: human
files:
  - k8s/50-api.yaml
  - deploy/helm/memtrace/templates/50-api.yaml
  - deploy/helm/memtrace/values.yaml
  - docs-site/platform/mcp.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: 41b1492dd7f8
sessions: 81e9de8b-3092-4f74-b229-a8b75bfe3548
accepted_by: Marta
accepted_on: 2026-12-19
---
# Que el límite del MCP se pueda cambiar desde el despliegue

## Request
«Pasar `MCP_RATE_LIMIT_PER_MINUTE` a `k8s/` y Helm. Haz esto» (pendiente que dejó la tarea `T-20261219-mcp-rate-limit`).

## Clarifications
- Q: ¿Se pasa el límite del MCP a Kustomize y a Helm? | A: «Pasar MCP_RATE_LIMIT_PER_MINUTE a k8s/ y Helm. haz esto» | by: Marta
- Q: Detalles menores (nombre del valor de Helm, valor por defecto) | A: decididos por Claude por el mandato «sé autónomo»; quedan en Assumptions | by: Marta

## Target shape
Hoy la API lee `MCP_RATE_LIMIT_PER_MINUTE` (por defecto 120), pero ningún despliegue la define, así que la frase de la guía «un administrador puede subir el límite con `MCP_RATE_LIMIT_PER_MINUTE`» no se puede cumplir sin editar el manifiesto a mano.

`k8s/50-api.yaml` (contenedor `api`):

```yaml
        # Peticiones por minuto y por token en /api/mcp (ADR-110); pasado el límite responde 429
        - name: MCP_RATE_LIMIT_PER_MINUTE
          value: "120"
```

Chart: la misma variable con `value: {{ .Values.mcpRateLimitPerMinute | quote }}` y, en `values.yaml`, `mcpRateLimitPerMinute: 120`. Se cambia con `helm upgrade --set mcpRateLimitPerMinute=300`.

## Decisions
- Mismo valor por defecto (120) que el código: no cambia el comportamiento de nadie.
- Sin ADR: es una variable de entorno de un límite ya decidido (ADR-110).

## Acceptance criteria
- [x] `k8s/50-api.yaml` y el chart definen `MCP_RATE_LIMIT_PER_MINUTE` con 120 por defecto; `python3 scripts/check-helm-parity.py` pasa | evidence: `helm template` sin `--set` da `value: "120"`; «OK: el chart coincide con Kustomize (96 objetos de Kustomize, 94 del chart)»
- [x] `helm template` con `--set mcpRateLimitPerMinute=300` produce `"300"` en el Deployment de la API | evidence: `helm template t deploy/helm/memtrace --set mcpRateLimitPerMinute=300` → `MCP_RATE_LIMIT_PER_MINUTE` / `value: "300"`
- [x] La guía del MCP explica cómo cambiar el límite en Kustomize y en Helm; `python3 scripts/check-md-links.py` pasa | evidence: sección «Change the rate limit» en `docs-site/platform/mcp.md`; «OK: 285 Markdown files, no broken relative links»

## Assumptions
- [x] El valor de Helm se llama `mcpRateLimitPerMinute`, al nivel de `publicUrl` (no dentro de un bloque `api:`, que no existe en `values.yaml`) | confirmed: Marta 2026-12-19
- [x] No se redespliega la API en el clúster local: basta comprobar el render del chart y el manifiesto | confirmed: Marta 2026-12-19

## Next step
Marta valida con el plan de pruebas, `/confirm` y `/accept`; después se fusiona a main sin subirla.

## History
- 2026-12-19: creada.
