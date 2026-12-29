# Operaciones: instalación, copias de seguridad y rendimiento

Cómo instalar MemTrace en un clúster de Kubernetes real, cómo mantener a salvo sus datos y demostrar que puedes recuperarlos, y cómo comprobar que aguanta tu tráfico.

## Instalar con Helm {#install-with-helm}

`make up` es para tu portátil. Para un clúster compartido, usa el chart de Helm de `deploy/helm/memtrace`. Instala las mismas piezas: ClickHouse, Postgres, el Collector, la API, el dashboard y la documentación.

Necesitas un clúster con una StorageClass por defecto y Helm 3. Las imágenes vienen listas: cada release las publica, para amd64 y arm64, en `ghcr.io/martia-es/memtrace/<name>` (`api`, `ingest`, `dashboard`, `docs`, `model-pricing`, `model-quality`, `mem`, `mem-discovery`). Por defecto, el chart descarga la versión que coincide con la del chart, así que no necesitas construir ni subir nada.

Si prefieres tu propio registro (clúster sin conexión a internet, réplica, política), copia allí esas imágenes y apunta `images.<name>.repository` a él, como en el ejemplo de abajo. Para fijar una versión, define `images.<name>.tag`.

1. Escribe un `my-values.yaml` con lo que es tuyo:

```yaml
publicUrl: https://memtrace.example.com
images:                        # optional: only if you use your own registry or pin a version
  api:       { repository: registry.example.com/memtrace/api, tag: "1.0.0" }
  dashboard: { repository: registry.example.com/memtrace/dashboard, tag: "1.0.0" }
  docs:      { repository: registry.example.com/memtrace/docs, tag: "1.0.0" }
  # modelPricing, modelQuality and topicExtraction work the same way
storage:
  className: fast-ssd          # empty = the cluster default
  clickhouse: { size: 100Gi }
ingress:
  enabled: true
  className: nginx
  host: memtrace.example.com
  tls: { secretName: memtrace-tls }
secrets:
  oauth:                       # Google / Microsoft login
    googleClientId: "..."
    googleClientSecret: "..."
  resend:
    apiKey: "..."
    emailFrom: "MemTrace <invites@example.com>"
```

2. Instálalo:

```bash
helm install memtrace deploy/helm/memtrace -n memtrace --create-namespace -f my-values.yaml
kubectl -n memtrace rollout status deployment/api
```

No añadas `--wait`: hay un volumen que se queda en `Pending` hasta que se ejecuta su primer job, y Helm se quedaría esperándolo.

Las migraciones de base de datos se ejecutan como jobs en cada instalación y actualización (`kubectl -n memtrace get jobs`). Para actualizar, cambia los valores o las etiquetas de las imágenes y ejecuta `helm upgrade` con el mismo `-f`.

### Alta disponibilidad {#high-availability}

Por defecto, el chart ejecuta una copia de la mayoría de las piezas, igual que `make up`. Para un clúster compartido, activa el perfil de alta disponibilidad:

```yaml
profile: ha
```

Ejecuta dos copias de la API, el dashboard, la documentación y los dos Collectors, y tres del servicio de ingesta. Cada pieza tiene un `PodDisruptionBudget` (una actualización o el vaciado de un nodo nunca deja fuera más de una copia) y sus pods se reparten entre nodos cuando el clúster tiene varios. Para elegir tú un número, defínelo a mano y prevalecerá sobre el perfil:

```yaml
profile: ha
replicas:
  api: 4
```

Lo que el perfil **no** cubre:

- **Kafka:** define `broker.replicas: 3` como antes.
- **ClickHouse y Postgres:** siguen con una sola copia cada uno. Si quieres una base de datos que sobreviva a la pérdida de un nodo, usa una gestionada (consulta *Usar una base de datos gestionada*).

### Comprobar las imágenes {#check-the-images}

Cada imagen está firmada con [cosign](https://docs.sigstore.dev/cosign/overview/) (sin claves, con la identidad del workflow de GitHub que la construyó) y lleva su SBOM en formato SPDX. Antes de ejecutar una imagen, comprueba que procede del workflow de release de este proyecto:

```bash
cosign verify ghcr.io/martia-es/memtrace/api:0.6.3 \
  --certificate-identity-regexp 'https://github.com/martia-es/memtrace/.github/workflows/publish-images.yml@.*' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

Para leer la lista de paquetes que hay dentro de una imagen (su SBOM):

```bash
docker buildx imagetools inspect ghcr.io/martia-es/memtrace/api:0.6.3 --format '{{ json .SBOM }}'
```

### Contraseñas y secretos {#passwords-and-secrets}

Por defecto, el chart **genera** las contraseñas (ClickHouse, Postgres y el token interno de ingesta) la primera vez y las conserva en cada actualización. Lee una con:

```bash
kubectl -n memtrace get secret clickhouse-credentials -o jsonpath='{.data.password}' | base64 -d
```

Si gestionas los secretos en otro sitio (External Secrets, Sealed Secrets, Vault), define `secrets.create: false` y crea tú estos Secrets en el namespace:

| Secret | Claves |
|---|---|
| `clickhouse-credentials` | `password`, `writer-password`, `retention-password`, `reader-password`, `collector-password`, `sync-password`, `maintenance-password`, `rollup-password` |
| `postgres-credentials` | `password` |
| `ingest-internal` | `token` |
| `identity-oauth-credentials` | `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_APPLICATION_ID`, `MICROSOFT_TENANT_ID`, `MICROSOFT_CLIENT_SECRET`; opcionales: `AUTH_ALLOWED_DOMAINS`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_NAME` |
| `resend-credentials` | `RESEND_API_KEY`, `EMAIL_FROM` |
| `github-app-credentials` (opcional) | `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` |
| `api-secrets-key` (opcional, cifra los tokens de GitLab y las claves de modelos de IA) | `MEMTRACE_SECRETS_KEY` |
| `backup-s3` (opcional) | `bucket`, `prefix`, `region`, `endpoint`, `access-key-id`, `secret-access-key` |

#### External Secrets Operator {#external-secrets-operator}

[External Secrets Operator](https://external-secrets.io/) guarda los valores en tu gestor de secretos y crea los Secrets de Kubernetes para MemTrace. El chart trae un ejemplo en `deploy/helm/memtrace/examples/external-secrets/` (AWS Secrets Manager; cambia `provider` para usar otro):

```bash
kubectl apply -n memtrace -f deploy/helm/memtrace/examples/external-secrets/
helm install memtrace deploy/helm/memtrace -n memtrace -f my-values.yaml --set secrets.create=false
```

En el gestor, cada Secret es una entrada `memtrace/<secret name>` que contiene un objeto JSON con las claves de la tabla anterior. Usa valores aleatorios largos (letras y dígitos).

#### Las contraseñas de desarrollo se rechazan {#development-passwords-are-refused}

Las contraseñas del repositorio terminan en `dev-only` y son públicas. Con el chart, `helm install` falla si defines una, y si un Secret externo contiene una, los Jobs de migración, la API y el servicio de ingesta se detienen con un mensaje que nombra las variables. El desarrollo local (`make up`) no se ve afectado.

#### Rotar contraseñas {#rotate-passwords}

1. Cambia los valores: en tu gestor de secretos (espera a que el operador los sincronice) o, con `secrets.create: true`, con `helm upgrade --set secrets...`.
2. Aplícalos:

```bash
scripts/rotate-secrets.sh <namespace> <release> deploy/helm/memtrace -f my-values.yaml
```

Reinicia ClickHouse, cambia la contraseña de Postgres, ejecuta los Jobs de migración (actualizan los usuarios de ClickHouse) y reinicia los Collectors, ingest y la API. Cuenta con unos segundos de errores. Cambiar `AUTH_SECRET` cierra la sesión de todo el mundo. Las contraseñas de una base de datos gestionada se cambian en tu proveedor.

### Usar una base de datos gestionada {#use-a-managed-database}

Define `clickhouse.external.host` y/o `postgres.external.host` y el chart no desplegará esa base de datos. Su Service `clickhouse` / `postgres` se convierte en un alias de tu host, así que no cambia nada más. Dos cosas que debes saber:

- Las copias de seguridad de ClickHouse (más abajo) se desactivan para un ClickHouse externo: usa las copias de tu proveedor.
- Las network policies solo conocen las bases de datos del chart. Define `networkPolicy.enabled: false`, o añade reglas para tu host.

### Caché de lectura (Redis) {#read-cache-redis}

El chart también ejecuta un pequeño Redis (sin disco) que la API usa como caché compartida: cuando muchas personas abren el mismo proyecto, ClickHouse responde cada consulta una vez en lugar de una vez por persona. Overview, Errors y las listas Traces y Conversations pueden tener hasta 5 s de antigüedad en intervalos cortos (15 s hasta 24 h, 60 s más allá). Solo la API puede acceder a él, y nunca contiene nada que no esté ya en ClickHouse.

- Si Redis se detiene, no se rompe nada: la API lee ClickHouse directamente, solo que más lento, y escribe un aviso en su log (como mucho uno por minuto).
- Las actualizaciones en directo del dashboard usan una conexión larga por cada pestaña abierta (`/api/v1/experiments/<id>/live`, server-sent events). El nginx del propio dashboard ya está preparado para ello. Si pones otro proxy o ingress delante, desactiva el buffering de respuestas para esa ruta y permite conexiones de una hora o más; si no, el botón muestra **Live · slow** y la página comprueba cada 30 s. Cada copia de la API acepta hasta 500 conexiones en directo.
- Para usar el tuyo, define `redis.external.host` (puerto 6379, sin contraseña) y el chart no desplegará el pod. Añade reglas de network policy para él o define `networkPolicy.enabled: false`, como con una base de datos gestionada.

### Network policies {#network-policies}

Están activadas por defecto y necesitan un plugin de red que las haga cumplir (Calico, Cilium). Define `networkPolicy.ingressNamespace` con el namespace de tu ingress controller y `networkPolicy.internalCidrs` con los rangos de pods y servicios de tu clúster, para que la API no pueda acceder a ellos. El servicio `ingest` solo habla con Postgres (para comprobar las claves de API) y con el Collector.

## Límites de peticiones de la API {#api-rate-limits}

La API de consulta limita las peticiones por persona o clave de API, por organización y por IP (valores en `apiRateLimits`, consulta [la referencia de la API](/es/platform/api#rate-limits)). Los contadores viven en Redis, así que todas las réplicas de la API los comparten; si Redis está caído, cada réplica cuenta por su cuenta. La IP del cliente se lee de `X-Forwarded-For`: si pones proxies o un balanceador de carga delante, define `apiRateLimits.trustedProxyHops` con el número total de proxies, o todos compartirán un único límite anónimo.

## Cifrado {#encryption}

**En tránsito.** Con `ingress.enabled: true`, el chart exige `ingress.tls.secretName` (un Secret de certificado, por ejemplo emitido por [cert-manager](https://cert-manager.io/)); la instalación falla sin él. Si TLS termina delante del Ingress (un balanceador de carga en la nube), define `ingress.tls.allowInsecure: true` y asegúrate de que envía `X-Forwarded-Proto: https`. El dashboard y la documentación envían `Strict-Transport-Security` en las peticiones que llegaron por HTTPS. El tráfico entre pods dentro del clúster no va cifrado.

**En reposo.** MemTrace no cifra los discos; lo hace la infraestructura:

- Define `storage.className` con una StorageClass con cifrado (por ejemplo, una clase de EBS o Persistent Disk con tu clave KMS). Se aplica a volúmenes nuevos: mover los datos existentes requiere una copia de seguridad y una restauración.
- Activa el cifrado por defecto en el bucket de copias de seguridad.
- Con bases de datos gestionadas, activa su cifrado.

## Pods de base de datos {#database-pods}

ClickHouse y Postgres se ejecutan con sus propios usuarios no root (101 y 70), con un sistema de archivos raíz de solo lectura y sin capacidades de Linux. Un breve init container se ejecuta como root para corregir la propiedad de los volúmenes creados por versiones anteriores; no borra nada.

## Copias de seguridad y restauración {#backups-and-restore}

MemTrace guarda los traces en ClickHouse y todo lo demás (usuarios, datasets, prompts, evaluaciones, alertas, registro de auditoría) en Postgres, así que una copia de seguridad cubre ambos.

## Qué se ejecuta por defecto {#what-runs-by-default}

Cada noche, sin configurar nada, MemTrace hace copia de seguridad de las dos bases de datos:

| Base de datos | Cuándo (UTC) | Qué se guarda | Se conserva |
|---|---|---|---|
| Postgres | 02:30 | Un `pg_dump` comprimido de la base de datos de identidad | 7 días |
| ClickHouse | 02:45 | Una copia de la base de datos `memtrace` (traces, spans, puntuaciones, feedback), hecha por el sidecar `clickhouse-backup` | 7 días |

Ambas van al volumen `backups` del clúster. Eso te protege de un borrado equivocado o de una mala migración, pero **no de perder el disco en el que se ejecuta el clúster**. Para eso, envía las copias a un bucket (siguiente sección).

Ejecuta una copia ahora, sin esperar a la noche:

```bash
make backup
```

## Enviar las copias a un bucket (S3 o compatible) {#send-backups-to-a-bucket-s3-or-compatible}

Con Helm, define `backup.s3.bucket`, `accessKeyId`, `secretAccessKey` (y `region`, `prefix`, `endpoint`) en tus valores y el chart creará el Secret. Si no, crea un Secret llamado `backup-s3` en el namespace `memtrace`. En cuanto exista, ambos jobs subirán además cada copia al bucket (AWS S3, MinIO, Cloudflare R2, etc.). Con Helm, si creas el Secret a mano, ejecuta después `helm upgrade`: así se abre la salida HTTPS (puerto 443) que ClickHouse necesita para subir la copia.

```bash
kubectl -n memtrace create secret generic backup-s3 \
  --from-literal=bucket=my-memtrace-backups \
  --from-literal=access-key-id=... \
  --from-literal=secret-access-key=... \
  --from-literal=region=eu-west-1 \
  --from-literal=prefix=memtrace \
  --from-literal=endpoint=https://s3.example.com   # only for non-AWS storage
kubectl -n memtrace rollout restart statefulset/clickhouse   # the ClickHouse sidecar reads it at start
```

Las copias quedan en `<prefix>/postgres/` y `<prefix>/clickhouse/`. **El bucket decide cuánto duran**: añade una regla de ciclo de vida (por ejemplo, que caduquen a los 30 días). MemTrace no borra nada del bucket.

## Demostrar que una copia funciona {#prove-a-backup-works}

Una copia que nunca has restaurado es una suposición. Esto restaura la última copia de cada base de datos en una base de datos **temporal**, compara cada tabla con la real y elimina la base de datos temporal. Tus datos reales no se tocan.

```bash
make restore-test
```

Imprime una línea por tabla con las filas de la copia y de la base de datos en producción, y termina con `OK` para cada base de datos. Unas pocas filas de diferencia son normales: son cambios hechos después de la copia. Una tabla con el motor `Join` (`model_price_lookup`, los precios usados para calcular el coste de cada span) muestra 0 filas en la copia: la copia solo conserva su estructura, y la reconstruyes tras una restauración real (consulta más abajo). Falla si falta una tabla o la copia está vacía.

Hazlo después de configurar el bucket y tras cualquier actualización de MemTrace.

## Restaurar de verdad {#restore-for-real}

Restaura solo después de haber decidido que los datos en producción están mal o se han perdido.

**Postgres**: restaura en la base de datos el volcado que quieras.

```bash
kubectl -n memtrace exec -i postgres-0 -- pg_restore -U memtrace -d memtrace_identity --clean --if-exists < memtrace_identity-<date>.dump
```

Primero copia el volcado fuera del volumen `backups` (o descárgalo del bucket).

**ClickHouse**: pide al sidecar que restaure una copia. `rm=true` elimina antes las tablas existentes.

```bash
kubectl -n memtrace port-forward clickhouse-0 7171
curl -u backup:<clickhouse password> "localhost:7171/backup/list"                 # names and where each one is
curl -u backup:<clickhouse password> -X POST "localhost:7171/backup/download/<backup-name>"   # only if it is not local
curl -u backup:<clickhouse password> -X POST "localhost:7171/backup/restore/<backup-name>?rm=true"
```

Detén el Collector (`kubectl -n memtrace scale deployment/otel-collector --replicas=0`) mientras restauras y vuelve a arrancarlo después.

A continuación, reconstruye la tabla de consulta de precios. La copia no conserva los datos de las tablas con el motor `Join`, así que `model_price_lookup` vuelve vacía y, hasta que la rellenes, los spans nuevos se almacenan con coste 0 (el siguiente `make pricing-sync` también la rellenaría):

```bash
kubectl -n memtrace exec clickhouse-0 -c clickhouse -- clickhouse-client --password <clickhouse password> \
  -q "INSERT INTO memtrace.model_price_lookup SELECT * FROM memtrace.model_price_lookup_source"
```

## Conviene saber {#good-to-know}

- **Retención de datos y copias de seguridad.** La retención (consulta [Protección de datos](/es/platform/data-protection)) borra los traces antiguos de ClickHouse. Una copia hecha antes del borrado los sigue teniendo hasta que la propia copia caduque. Si necesitas que los datos desaparezcan para siempre, no conserves las copias más tiempo que tu retención más corta.
- **Las copias protegen contra la pérdida, no contra las caídas.** Cada base de datos se ejecuta como una única instancia. Si está caída, MemTrace está caído hasta que vuelva.
- **Espacio en disco.** Las copias viven por defecto en un volumen de 5 Gi. Amplía el PersistentVolumeClaim `backups` si tus traces son grandes.
- **Una copia fallida se ve.** `kubectl -n memtrace get jobs` muestra las últimas ejecuciones; una fallida conserva sus logs (`kubectl -n memtrace logs job/<name>`).

## El pipeline de ingesta (Kafka) {#the-ingestion-pipeline-kafka}

Los traces no van directamente del Collector a ClickHouse. Pasan por **Apache Kafka**, para que no se pierda nada cuando ClickHouse va lento o está caído, y para que ningún pod que gestiona tráfico guarde datos propios:

```
agent → ingest → Collector (entry) → Kafka → Collector (writer) → ClickHouse
```

- **`ingest` y el Collector de entrada** no guardan nada: puedes reiniciarlos o escalarlos. El Collector de entrada enmascara datos personales (un subconjunto de formato fijo, consulta [Protección de datos](/es/platform/data-protection)) y publica en Kafka. Responde "recibido" solo después de que Kafka haya confirmado la escritura en todas las réplicas sincronizadas; si Kafka no puede, `ingest` responde `503` y el agente reintenta.
- **Kafka** conserva los traces durante **48 horas** o **512 MiB por partición**, lo que ocurra antes. Es un búfer, no un archivo: tu retención de traces es la de ClickHouse ([Protección de datos](/es/platform/data-protection)).
- **El Collector escritor** lee en grupo y escribe en ClickHouse. Si ClickHouse está caído, el escritor espera y los traces se acumulan en Kafka (visible como *lag* en Grafana); cuando ClickHouse vuelve, se escriben. Puedes ejecutar varios escritores, hasta el número de particiones (12 por defecto).

Ajustes (`values.yaml`, sección `broker`):

| Ajuste | Por defecto | En producción |
|---|---|---|
| `broker.replicas` | 1 | 3 |
| `broker.replicationFactor` | 1 | 3 |
| `broker.minInsyncReplicas` | 1 | 2 |
| `broker.partitions` | 12 | el máximo de escritores que quieras en paralelo (se puede subir, no bajar) |
| `broker.retentionHours` / `broker.retentionBytesPerPartition` | 48 / 512 MiB | a tu gusto, teniendo en cuenta los discos (`storage.kafka.size`, por nodo) |

Con tres nodos, uno puede fallar o actualizarse sin perder datos ni detener la ingesta.

**Usa un Kafka gestionado** (Amazon MSK, Confluent Cloud, Azure Event Hubs con su endpoint de Kafka) u otro broker compatible con Kafka, como Redpanda: define `broker.external.bootstrapServers` con sus direcciones, separadas por comas. El chart no desplegará entonces Kafka. Ajusta `networkPolicy` (sus reglas apuntan a los pods del propio chart) y, si tu broker lo requiere, la autenticación en los Collectors.

`ingest` ejecuta **2 copias** por defecto, así que una puede reiniciarse o sustituirse mientras la otra sigue recibiendo. El límite de peticiones por proyecto (600 por minuto, `INGEST_RATE_LIMIT_PER_MINUTE`) lo cuenta cada copia, así que un proyecto puede enviar hasta esa cantidad a cada una.

Escala las partes sin estado con `kubectl scale`:

```bash
kubectl -n memtrace scale deployment/ingest deployment/otel-collector --replicas=3
kubectl -n memtrace scale deployment/otel-collector-writer --replicas=4
```

**Autoescalado (opcional).** `autoscaling.enabled=true` escala `ingest` (nunca por debajo de 2 copias) y el Collector de entrada por CPU (necesita metrics-server), y el escritor según el lag de su grupo en Kafka con KEDA (`autoscaling.writer.mode: keda`, con KEDA instalado) o por CPU (`mode: hpa`). En local: `make metrics-server`, `make keda`, `make autoscaling`. Mantén `autoscaling.writer.max` igual o por debajo de `broker.partitions`.

**Entrega at-least-once, sin duplicados visibles.** Para no perder nunca un trace, un reintento puede escribir el mismo dos veces (un pod que muere, un agente que reintenta tras un timeout). MemTrace almacena cada span una sola vez: las copias se fusionan en segundo plano y cada lectura las colapsa, así que los recuentos, los costes y las tasas de error no se inflan.

**Versión de ClickHouse.** MemTrace usa ClickHouse 24.3. Si lo apuntas a un ClickHouse propio o gestionado (`clickhouse.external.host`), usa la 24.3 o posterior: allí leer sin duplicados es tan rápido como antes, y en la 23.8 es varias veces más lento.

**Mantenimiento.** Un job se ejecuta cada hora (`maintain-otel-traces`), compacta los días que ya no reciben datos, lo que mantiene las lecturas rápidas, y elimina la tabla de traces anterior siete días después del intercambio descrito abajo (`make compact` lo ejecuta ahora).

**Actualizar una instalación que ya tiene datos.** La release crea una segunda tabla de traces y un Job (`dedupe-otel-traces`) la intercambia **sin detener la ingesta**: copia el histórico, intercambia las dos tablas y recoge lo que haya llegado mientras tanto. Compruébalo con `kubectl -n memtrace logs job/dedupe-otel-traces`. La tabla anterior se conserva como `otel_traces_pre_dedup` por si necesitas volver atrás, y ocupa disco hasta que la elimines (`DROP TABLE memtrace.otel_traces_pre_dedup` una vez que hayas comprobado tus datos). Una tabla de traces muy grande tarda en copiarse: hazlo en una hora tranquila.

**Actualizar desde una versión sin Kafka.** El antiguo Collector único guardaba una cola en un volumen (`otel-collector-queue`). Espera a que esté vacía (la métrica `otelcol_exporter_queue_size` estaba en 0), actualiza y después elimina el volumen: `kubectl -n memtrace delete pvc otel-collector-queue`.

## Monitorización (Prometheus y Grafana) {#monitoring-prometheus-and-grafana}

Un complemento opcional que te permite **ver** el pipeline de ingesta en lugar de leer logs: cuántos traces llegan, cuántos se rechazan y por qué, cuánto tardan, si el Collector puede escribir en ClickHouse y si la base de datos de identidad responde. Está desactivado por defecto.

```bash
make monitoring       # local cluster: deploys Prometheus and Grafana and opens Grafana
make monitoring-down  # removes them
```

Grafana se abre en `http://localhost:3000` (usuario `admin`, contraseña `memtrace-grafana-dev-only` en un clúster local) con el dashboard **MemTrace · Pipeline de ingesta** ya cargado. Prometheus está en `http://localhost:9090`; su página **Alerts** muestra qué reglas de alerta están activas.

Con Helm, actívalo con `--set monitoring.enabled=true`. El chart genera la contraseña de administrador de Grafana la primera vez y la conserva (léela con `kubectl -n memtrace get secret grafana-admin -o jsonpath='{.data.password}' | base64 -d`); define `secrets.grafana.password` para elegirla.

Lo que obtienes:

| Pieza | Qué muestra |
|---|---|
| Dashboard | Peticiones por segundo por código de estado, latencia (p50, p95, p99), rechazos por motivo, entregas al Collector, caché de claves de API, spans por etapa (recibidos, publicados en Kafka, escritos en ClickHouse), el lag de los escritores en Kafka, memoria, disco libre en ClickHouse |
| Reglas de alerta | Un pod que no responde, ninguna réplica de `ingest` viva, más de un 5 % de peticiones fallando, `ingest` sin poder acceder a Postgres o al Collector, un Collector sin poder entregar, ningún escritor leyendo de Kafka, escritores con un retraso de más de 1.000 mensajes (o 20.000), ningún nodo de Kafka visible, ClickHouse con menos de un 20 % de disco libre |

Conviene saber:

- **Las alertas se evalúan y se muestran, no se envían.** Aquí Prometheus no tiene Alertmanager: para recibir un correo o un mensaje de Slack, añade uno y apunta Prometheus a él. Las alertas de [Alertas y presupuestos](/es/platform/alerts) de la aplicación son otra cosa: tratan sobre la calidad de tus agentes, no sobre la plataforma.
- **El ingress no publica Grafana.** Ábrelo con `kubectl -n memtrace port-forward svc/grafana 3000:3000`. Si lo publicas, añade una network policy que permita a tu ingress controller acceder al puerto 3000.
- **Los datos se conservan 15 días** en un volumen de 5 Gi para Prometheus y otro de 1 Gi para Grafana (`storage.prometheus.size`, `storage.grafana.size`). Son datos de monitorización, no forman parte de las copias de seguridad.
- **El estado de Postgres se actualiza con el tráfico.** La tarjeta "Postgres seen from ingest" y su alerta cambian cuando llegan peticiones, porque es entonces cuando `ingest` habla con Postgres.

## Comprobar el rendimiento (load gate) {#check-performance-load-gate}

Antes de confiar tráfico real a un clúster, o después de cambiar su tamaño, ejecuta el load gate. Envía traces como lo hace un agente real (SDK, luego el servicio de ingesta, el Collector y ClickHouse), consulta la API como lo haría un usuario y falla si algo queda por debajo del listón.

```bash
make load-gate            # against the cluster `kubectl` points to, namespace memtrace
```

Necesita acceso con `kubectl` y el SDK de Python (`pip install -e sdk/python`). Crea su propio usuario, organización, experiment y clave de API de prueba directamente en Postgres, así que no necesita iniciar sesión y nunca toca tus datos.

| Qué mide | Cómo | Límite por defecto |
|---|---|---|
| **Spans perdidos** | Spans enviados por el SDK menos spans encontrados en ClickHouse tras un máximo de 90 s | 0 |
| **Ritmo de ingesta** | Una ráfaga de 3.000 spans sin pausas, hasta que todos quedan almacenados. Se comprueba cada pocos segundos, así que tómalo como un mínimo, no como una velocidad precisa | al menos 300 spans/s |
| **Velocidad de consulta** | p95 del endpoint de Overview en 40 llamadas | como mucho 500 ms |
| **Memoria del Collector** | Memoria residente del Collector tras la ejecución | como mucho 600 MB |

Los límites están en `load-testing/thresholds.json`. Se fijaron con un amplio margen sobre una ejecución en un portátil (de 1.000 a 6.000 spans/s según la ejecución, 30-45 ms, 140-170 MB), así que detectan una regresión real y no una máquina lenta. Ajústalos cuando conozcas las cifras normales de tu clúster, o pasa `--thresholds my-limits.json`.

Opciones útiles:

| Opción | Uso |
|---|---|
| `--agents 100 --rounds 10` | Más agentes simulados y más rondas |
| `--burst-spans 20000` | Una ráfaga mayor para el ritmo de ingesta |
| `--report result.json` | Guardar las cifras como JSON |
| `--no-fail` | Solo medir, para fijar tus propios límites |
| `--cleanup` | Borrar lo que dejaron ejecuciones anteriores (sus organizaciones y traces) |

Cada ejecución deja un experiment llamado `Load gate <id>` y sus traces. Solo aparecen en la lista de organizaciones del usuario de prueba, pero ejecuta `--cleanup` cuando termines.

En GitHub, la misma comprobación se ejecuta cada noche y bajo demanda (el workflow **Load gate**). Instala MemTrace con el chart de Helm en un clúster temporal y conserva el informe como artifact.
