#!/bin/sh
# Aplica contraseñas nuevas a una instalación de Helm (ADR-087). Antes, cambia los Secret (en tu gestor de secretos, y
# espera a que se sincronicen, o con `helm upgrade --set secrets...`). Puede haber unos segundos de errores.
# Uso: scripts/rotate-secrets.sh <namespace> <release> [ruta-del-chart] [opciones extra de helm...]
set -eu
[ $# -ge 2 ] || { echo "uso: $0 <namespace> <release> [chart] [opciones de helm]" >&2; exit 2; }
ns=$1; release=$2; shift 2
chart=deploy/helm/memtrace
if [ $# -gt 0 ]; then chart=$1; shift; fi
k() { kubectl -n "$ns" "$@"; }
exists() { k get "$1" >/dev/null 2>&1; }

# 1. ClickHouse: el usuario `default` toma la contraseña del Secret al arrancar. Con una base externa no hay pod.
if exists statefulset/clickhouse; then
  k rollout restart statefulset/clickhouse
  k rollout status statefulset/clickhouse --timeout=300s
fi

# 2. Postgres solo lee POSTGRES_PASSWORD al crear el disco: se cambia con SQL. La clave va por la entrada estándar.
if exists statefulset/postgres; then
  k get secret postgres-credentials -o jsonpath='{.data.password}' | base64 -d \
    | awk -v q="'" '{ gsub(q, q q); printf "ALTER ROLE memtrace PASSWORD %s%s%s;\n", q, $0, q }' \
    | k exec -i statefulset/postgres -c postgres -- psql -q -v ON_ERROR_STOP=1 -U memtrace -d memtrace_identity
  k rollout restart statefulset/postgres
  k rollout status statefulset/postgres --timeout=300s
fi

# 3. Los Jobs de migración (uno nuevo por revisión) ponen las contraseñas nuevas de los usuarios de ClickHouse.
helm upgrade "$release" "$chart" -n "$ns" --reuse-values "$@"

# 4. Lo que tiene las contraseñas en memoria. Los CronJob leen el Secret en cada ejecución.
for d in otel-collector otel-collector-writer ingest api; do
  if exists "deployment/$d"; then
    k rollout restart "deployment/$d"
    k rollout status "deployment/$d" --timeout=300s
  fi
done
echo "Rotación aplicada."
