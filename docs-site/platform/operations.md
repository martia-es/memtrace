# Operations: install, backups and performance

How to install MemTrace on a real Kubernetes cluster, how to keep its data safe and prove you can get it back, and how to check that it keeps up with your traffic.

## Install with Helm

`make up` is for your laptop. For a shared cluster, use the Helm chart in `deploy/helm/memtrace`. It installs the same pieces: ClickHouse, Postgres, the Collector, the API, the dashboard and the docs.

You need a cluster with a default StorageClass and Helm 3. The images come ready: every release publishes them, for amd64 and arm64, to `ghcr.io/martia-es/memtrace/<name>` (`api`, `ingest`, `dashboard`, `docs`, `model-pricing`, `model-quality`, `mem`, `mem-discovery`). By default the chart pulls the version that matches the chart, so you don't need to build or push anything.

If you prefer your own registry (air-gapped cluster, mirror, policy), copy those images there and point `images.<name>.repository` at it, as in the example below. To pin a version, set `images.<name>.tag`.

1. Write a `my-values.yaml` with what is yours:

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

2. Install it:

```bash
helm install memtrace deploy/helm/memtrace -n memtrace --create-namespace -f my-values.yaml
kubectl -n memtrace rollout status deployment/api
```

Do not add `--wait`: one volume stays `Pending` until its first job runs, and Helm would wait for it.

The database migrations run as jobs on every install and upgrade (`kubectl -n memtrace get jobs`). To upgrade, change the values or the image tags and run `helm upgrade` with the same `-f`.

### High availability

By default the chart runs one copy of most pieces, as `make up` does. For a shared cluster, turn on the high availability profile:

```yaml
profile: ha
```

It runs two copies of the API, the dashboard, the docs and the two Collectors, and three of the ingestion service. Each piece gets a `PodDisruptionBudget` (an upgrade or a node drain never takes down more than one copy) and its pods are spread across nodes when the cluster has several. To pick a number yourself, set it by hand and it wins over the profile:

```yaml
profile: ha
replicas:
  api: 4
```

What the profile does **not** cover:

- **Kafka:** set `broker.replicas: 3` as before.
- **ClickHouse and Postgres:** they stay as one copy each. For a database that survives the loss of a node, use a managed one (see *Use a managed database*).

### Check the images

Every image is signed with [cosign](https://docs.sigstore.dev/cosign/overview/) (keyless, with the identity of the GitHub workflow that built it) and carries its SBOM in SPDX format. Check that an image comes from this project's release workflow before you run it:

```bash
cosign verify ghcr.io/martia-es/memtrace/api:0.6.3 \
  --certificate-identity-regexp 'https://github.com/martia-es/memtrace/.github/workflows/publish-images.yml@.*' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

To read the list of packages inside an image (its SBOM):

```bash
docker buildx imagetools inspect ghcr.io/martia-es/memtrace/api:0.6.3 --format '{{ json .SBOM }}'
```

### Passwords and secrets

By default the chart **generates** the passwords (ClickHouse, Postgres and the internal ingest token) the first time and keeps them on every upgrade. Read one with:

```bash
kubectl -n memtrace get secret clickhouse-credentials -o jsonpath='{.data.password}' | base64 -d
```

If you manage secrets elsewhere (External Secrets, Sealed Secrets, Vault), set `secrets.create: false` and create these Secrets in the namespace yourself:

| Secret | Keys |
|---|---|
| `clickhouse-credentials` | `password`, `writer-password`, `retention-password`, `reader-password`, `collector-password`, `sync-password`, `maintenance-password`, `rollup-password` |
| `postgres-credentials` | `password` |
| `ingest-internal` | `token` |
| `identity-oauth-credentials` | `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_APPLICATION_ID`, `MICROSOFT_TENANT_ID`, `MICROSOFT_CLIENT_SECRET`; optional: `AUTH_ALLOWED_DOMAINS`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_NAME` |
| `resend-credentials` | `RESEND_API_KEY`, `EMAIL_FROM` |
| `github-app-credentials` (optional) | `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` |
| `api-secrets-key` (optional, encrypts the GitLab tokens and the AI model keys) | `MEMTRACE_SECRETS_KEY` |
| `backup-s3` (optional) | `bucket`, `prefix`, `region`, `endpoint`, `access-key-id`, `secret-access-key` |

#### External Secrets Operator

[External Secrets Operator](https://external-secrets.io/) keeps the values in your secret manager and creates the Kubernetes Secrets for MemTrace. The chart has an example in `deploy/helm/memtrace/examples/external-secrets/` (AWS Secrets Manager; change `provider` for another one):

```bash
kubectl apply -n memtrace -f deploy/helm/memtrace/examples/external-secrets/
helm install memtrace deploy/helm/memtrace -n memtrace -f my-values.yaml --set secrets.create=false
```

In the manager, each Secret is one entry `memtrace/<secret name>` holding a JSON object with the keys of the table above. Use long random values (letters and digits).

#### Development passwords are refused

The passwords in the repository end in `dev-only` and are public. With the chart, `helm install` fails if you set one, and if an external Secret contains one, the migration Jobs, the API and the ingest service stop with a message naming the variables. Local development (`make up`) is not affected.

#### Rotate passwords

1. Change the values: in your secret manager (wait until the operator syncs them) or, with `secrets.create: true`, with `helm upgrade --set secrets...`.
2. Apply them:

```bash
scripts/rotate-secrets.sh <namespace> <release> deploy/helm/memtrace -f my-values.yaml
```

It restarts ClickHouse, changes the Postgres password, runs the migration Jobs (they update the ClickHouse users) and restarts the Collectors, ingest and API. Expect a few seconds of errors. Changing `AUTH_SECRET` signs everyone out. Passwords of a managed database are changed in your provider.

### Use a managed database

Set `clickhouse.external.host` and/or `postgres.external.host` and the chart does not deploy that database. Its `clickhouse` / `postgres` Service becomes an alias to your host, so nothing else changes. Two things to know:

- ClickHouse backups (below) are turned off for an external ClickHouse: use your provider's backups.
- The network policies only know the databases of the chart. Set `networkPolicy.enabled: false`, or add rules for your host.

### Read cache (Redis)

The chart also runs a small Redis (no disk) that the API uses as a shared cache: when many people open the same project, ClickHouse answers each query once instead of once per person. Overview, Errors and the Traces and Conversations lists can be up to 5 s old on short ranges (15 s up to 24 h, 60 s beyond). Only the API can reach it, and it never holds anything that is not already in ClickHouse.

- If Redis stops, nothing breaks: the API reads ClickHouse directly, only slower, and writes a warning in its log (at most one a minute).
- The dashboard's live updates use one long connection per open tab (`/api/v1/experiments/<id>/live`, server-sent events). The dashboard's own nginx is already set up for it. If you put another proxy or ingress in front, turn response buffering off for that path and allow connections of an hour or more; otherwise the button shows **Live · slow** and the page checks every 30 s instead. Each API copy accepts up to 500 live connections.
- To use your own, set `redis.external.host` (port 6379, no password) and the chart does not deploy the pod. Add network policy rules for it or set `networkPolicy.enabled: false`, as with a managed database.

### Network policies

They are on by default and need a network plugin that enforces them (Calico, Cilium). Set `networkPolicy.ingressNamespace` to the namespace of your ingress controller and `networkPolicy.internalCidrs` to your cluster's pod and service ranges, so the API cannot reach them. The `ingest` service talks only to Postgres (to check API keys) and to the Collector.

## API rate limits

The query API limits requests per person or API key, per organization and per IP (values in `apiRateLimits`, see [the API reference](/platform/api#rate-limits)). The counters live in Redis, so all API replicas share them; if Redis is down each replica counts on its own. The client IP is read from `X-Forwarded-For`: if you put proxies or a load balancer in front, set `apiRateLimits.trustedProxyHops` to the total number of proxies, or everyone will share one anonymous limit.

## Encryption

**In transit.** With `ingress.enabled: true` the chart requires `ingress.tls.secretName` (a certificate Secret, for example issued by [cert-manager](https://cert-manager.io/)); the install fails without it. If TLS ends in front of the Ingress (a cloud load balancer), set `ingress.tls.allowInsecure: true` and make sure it sends `X-Forwarded-Proto: https`. The dashboard and docs send `Strict-Transport-Security` on requests that arrived over HTTPS. Traffic between pods inside the cluster is not encrypted.

**At rest.** MemTrace does not encrypt disks; the infrastructure does:

- Set `storage.className` to a StorageClass with encryption (for example, an EBS or Persistent Disk class with your KMS key). It applies to new volumes: moving existing data needs a backup and restore.
- Turn on default encryption in the backup bucket.
- With managed databases, turn on their encryption.

## Database pods

ClickHouse and Postgres run as their own non-root users (101 and 70) with a read-only root filesystem and no Linux capabilities. A short init container runs as root to fix the ownership of volumes created by earlier versions; it does not delete anything.

## Backups and restore

MemTrace keeps traces in ClickHouse and everything else (users, datasets, prompts, evaluations, alerts, audit log) in Postgres, so a backup covers both.

## What runs by default

Every night, with no setup, MemTrace backs up both databases:

| Database | When (UTC) | What is saved | Kept for |
|---|---|---|---|
| Postgres | 02:30 | A compressed `pg_dump` of the identity database | 7 days |
| ClickHouse | 02:45 | A backup of the `memtrace` database (traces, spans, scores, feedback), taken by the `clickhouse-backup` sidecar | 7 days |

Both go to the `backups` volume of the cluster. That protects you from a bad delete or a bad migration, but **not from losing the disk the cluster runs on**. For that, send the copies to a bucket (next section).

Run a backup now, without waiting for the night:

```bash
make backup
```

## Send backups to a bucket (S3 or compatible)

With Helm, set `backup.s3.bucket`, `accessKeyId`, `secretAccessKey` (and `region`, `prefix`, `endpoint`) in your values and the chart creates the Secret. Otherwise create a Secret called `backup-s3` in the `memtrace` namespace. As soon as it exists, both jobs upload every backup to the bucket as well (AWS S3, MinIO, Cloudflare R2, etc.). With Helm, if you create the Secret by hand, run `helm upgrade` afterwards: it opens the outbound HTTPS (port 443) rule ClickHouse needs to upload.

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

Backups land under `<prefix>/postgres/` and `<prefix>/clickhouse/`. **The bucket decides how long they live**: add a lifecycle rule (for example, expire after 30 days). MemTrace does not delete from the bucket.

## Prove a backup works

A backup you never restored is a guess. This restores the latest copy of each database into a **temporary** database, compares every table with the real one and removes the temporary database. Your real data is not touched.

```bash
make restore-test
```

It prints one line per table with the rows in the copy and in the live database, and ends with `OK` for each database. A few rows of difference are normal: they are changes made after the backup. A table with the `Join` engine (`model_price_lookup`, the prices used to cost each span) shows 0 rows in the copy: the backup keeps only its structure, and you rebuild it after a real restore (see below). It fails if a table is missing or the copy is empty.

Do this after setting up the bucket and after any upgrade of MemTrace.

## Restore for real

Restore only after you have decided that the live data is wrong or gone.

**Postgres**: restore the dump you want into the database.

```bash
kubectl -n memtrace exec -i postgres-0 -- pg_restore -U memtrace -d memtrace_identity --clean --if-exists < memtrace_identity-<date>.dump
```

Copy the dump out of the `backups` volume first (or download it from the bucket).

**ClickHouse**: ask the sidecar to restore a backup. `rm=true` drops the existing tables first.

```bash
kubectl -n memtrace port-forward clickhouse-0 7171
curl -u backup:<clickhouse password> "localhost:7171/backup/list"                 # names and where each one is
curl -u backup:<clickhouse password> -X POST "localhost:7171/backup/download/<backup-name>"   # only if it is not local
curl -u backup:<clickhouse password> -X POST "localhost:7171/backup/restore/<backup-name>?rm=true"
```

Stop the Collector (`kubectl -n memtrace scale deployment/otel-collector --replicas=0`) while you restore and start it again afterwards.

Then rebuild the price lookup. The backup does not keep the data of tables with the `Join` engine, so `model_price_lookup` comes back empty, and until you refill it new spans are stored with cost 0 (the next `make pricing-sync` would also refill it):

```bash
kubectl -n memtrace exec clickhouse-0 -c clickhouse -- clickhouse-client --password <clickhouse password> \
  -q "INSERT INTO memtrace.model_price_lookup SELECT * FROM memtrace.model_price_lookup_source"
```

## Good to know

- **Data retention and backups.** Retention (see [Data protection](/platform/data-protection)) deletes old traces from ClickHouse. A backup taken before the deletion still has them until the backup itself expires. If you need data gone for good, keep the backup lifetime no longer than your shortest retention.
- **Backups protect against loss, not downtime.** Each database runs as a single instance. If it is down, MemTrace is down until it is back.
- **Disk space.** Backups live in a 5 Gi volume by default. Resize the `backups` PersistentVolumeClaim if your traces are large.
- **A failed backup is visible.** `kubectl -n memtrace get jobs` shows the last runs; a failed one keeps its logs (`kubectl -n memtrace logs job/<name>`).

## The ingestion pipeline (Kafka)

Traces do not go straight from the Collector to ClickHouse. They pass through **Apache Kafka**, so that nothing is lost when ClickHouse is slow or down, and so that no pod that handles traffic keeps data of its own:

```
agent → ingest → Collector (entry) → Kafka → Collector (writer) → ClickHouse
```

- **`ingest` and the entry Collector** hold nothing: you can restart or scale them. The entry Collector masks personal data (a fixed-format subset, see [Data protection](/platform/data-protection)) and publishes to Kafka. It answers "received" only after Kafka has confirmed the write on every in-sync replica; if Kafka cannot, `ingest` answers `503` and the agent retries.
- **Kafka** keeps the traces for **48 hours** or **512 MiB per partition**, whichever comes first. It is a buffer, not an archive: your retention of traces is the one of ClickHouse ([Data protection](/platform/data-protection)).
- **The writer Collector** reads in a group and writes to ClickHouse. If ClickHouse is down, the writer waits and the traces pile up in Kafka (visible as *lag* in Grafana); when ClickHouse is back, they are written. You can run several writers, up to the number of partitions (12 by default).

Settings (`values.yaml`, section `broker`):

| Setting | Default | In production |
|---|---|---|
| `broker.replicas` | 1 | 3 |
| `broker.replicationFactor` | 1 | 3 |
| `broker.minInsyncReplicas` | 1 | 2 |
| `broker.partitions` | 12 | the most writers you want in parallel (it can be raised, not lowered) |
| `broker.retentionHours` / `broker.retentionBytesPerPartition` | 48 / 512 MiB | to taste, keeping disks in mind (`storage.kafka.size`, per node) |

With three nodes, one can fail or be updated without losing data or stopping ingestion.

**Use a managed Kafka** (Amazon MSK, Confluent Cloud, Azure Event Hubs with its Kafka endpoint) or another Kafka-compatible broker such as Redpanda: set `broker.external.bootstrapServers` to its addresses, separated by commas. The chart then does not deploy Kafka. Adjust `networkPolicy` (its rules point at the chart's own pods) and, if your broker requires it, authentication in the Collectors.

`ingest` runs **2 copies** by default, so one can restart or be replaced while the other keeps receiving. The request limit per project (600 per minute, `INGEST_RATE_LIMIT_PER_MINUTE`) is counted by each copy, so a project can send up to that much to every copy.

Scale the stateless parts with `kubectl scale`:

```bash
kubectl -n memtrace scale deployment/ingest deployment/otel-collector --replicas=3
kubectl -n memtrace scale deployment/otel-collector-writer --replicas=4
```

**Autoscaling (optional).** `autoscaling.enabled=true` scales `ingest` (never below 2 copies) and the entry Collector by CPU (needs metrics-server) and the writer by the lag of its group in Kafka with KEDA (`autoscaling.writer.mode: keda`, KEDA installed) or by CPU (`mode: hpa`). Locally: `make metrics-server`, `make keda`, `make autoscaling`. Keep `autoscaling.writer.max` at or below `broker.partitions`.

**At-least-once delivery, without duplicates you can see.** To never lose a trace, a retry can write the same one twice (a killed pod, an agent that retries after a timeout). MemTrace stores each span once: copies are folded in the background and every read collapses them, so counts, costs and error rates are not inflated.

**ClickHouse version.** MemTrace runs ClickHouse 24.3. If you point it at your own or a managed ClickHouse (`clickhouse.external.host`), use 24.3 or newer: reading without duplicates is as fast as before there, and several times slower on 23.8.

**Housekeeping.** A job runs every hour (`maintain-otel-traces`) that compacts the days that no longer receive data, which keeps reads fast, and removes the previous traces table seven days after the swap below (`make compact` runs it now).

**Upgrading an installation that already has data.** The release creates a second table for traces and a Job (`dedupe-otel-traces`) swaps it in **without stopping ingestion**: it copies the history, swaps the two tables, and picks up what arrived meanwhile. Check it with `kubectl -n memtrace logs job/dedupe-otel-traces`. The previous table is kept as `otel_traces_pre_dedup` in case you need to go back, and uses disk until you remove it (`DROP TABLE memtrace.otel_traces_pre_dedup` once you have checked your data). A very large traces table takes time to copy: do it in a quiet hour.

**Upgrading from a version without Kafka.** The old single Collector kept a queue on a volume (`otel-collector-queue`). Wait until it is empty (the metric `otelcol_exporter_queue_size` was 0), upgrade, and then delete the volume: `kubectl -n memtrace delete pvc otel-collector-queue`.

## Monitoring (Prometheus and Grafana)

An optional add-on that lets you **see** the ingestion pipeline instead of reading logs: how many traces arrive, how many are refused and why, how long they take, whether the Collector can write to ClickHouse, and whether the identity database answers. It is off by default.

```bash
make monitoring       # local cluster: deploys Prometheus and Grafana and opens Grafana
make monitoring-down  # removes them
```

Grafana opens at `http://localhost:3000` (user `admin`, password `memtrace-grafana-dev-only` in a local cluster) with the dashboard **MemTrace · Pipeline de ingesta** already loaded. Prometheus is at `http://localhost:9090`; its **Alerts** page shows which alert rules are firing.

With Helm, turn it on with `--set monitoring.enabled=true`. The chart generates the Grafana admin password the first time and keeps it (read it with `kubectl -n memtrace get secret grafana-admin -o jsonpath='{.data.password}' | base64 -d`); set `secrets.grafana.password` to choose it.

What you get:

| Piece | What it shows |
|---|---|
| Dashboard | Requests per second by status code, latency (p50, p95, p99), refusals by reason, deliveries to the Collector, API key cache, spans per stage (received, published to Kafka, written to ClickHouse), the lag of the writers in Kafka, memory, free disk in ClickHouse |
| Alert rules | A pod that does not answer, no `ingest` replica alive, more than 5 % of requests failing, `ingest` unable to reach Postgres or the Collector, a Collector unable to deliver, no writer reading from Kafka, writers lagging by more than 1,000 messages (or 20,000), no Kafka node visible, ClickHouse below 20 % free disk |

Good to know:

- **Alerts are evaluated and shown, not sent.** Prometheus has no Alertmanager here: to get an email or a Slack message, add one and point it at Prometheus. The alerts of [Alerts and budgets](/platform/alerts) in the app are a different thing: they are about your agents' quality, not about the platform.
- **Grafana is not published by the ingress.** Open it with `kubectl -n memtrace port-forward svc/grafana 3000:3000`. If you publish it, add a network policy that lets your ingress controller reach port 3000.
- **Data is kept 15 days** in a 5 Gi volume for Prometheus and a 1 Gi volume for Grafana (`storage.prometheus.size`, `storage.grafana.size`). They are monitoring data, not part of the backups.
- **Postgres status updates with traffic.** The "Postgres seen from ingest" tile and its alert change when requests arrive, because that is when `ingest` talks to Postgres.

## Check performance (load gate)

Before you trust a cluster with real traffic, or after changing its size, run the load gate. It sends traces the way a real agent does (SDK, then the ingest service, the Collector and ClickHouse), queries the API as a user would, and fails if something is below the bar.

```bash
make load-gate            # against the cluster `kubectl` points to, namespace memtrace
```

It needs `kubectl` access and the Python SDK (`pip install -e sdk/python`). It creates its own test user, organization, experiment and API key directly in Postgres, so it does not need a login and never touches your own data.

| What it measures | How | Default limit |
|---|---|---|
| **Lost spans** | Spans the SDK sent minus spans found in ClickHouse after up to 90 s | 0 |
| **Ingest rate** | A burst of 3,000 spans with no pauses, until every one is stored. It is checked every few seconds, so treat it as a floor, not a precise speed | at least 300 spans/s |
| **Query speed** | p95 of the Overview endpoint over 40 calls | at most 500 ms |
| **Collector memory** | Resident memory of the Collector after the run | at most 600 MB |

The limits live in `load-testing/thresholds.json`. They were set with a wide margin over a laptop run (1,000 to 6,000 spans/s depending on the run, 30-45 ms, 140-170 MB), so they catch a real regression and not a slow machine. Tighten them once you know your cluster's normal numbers, or pass `--thresholds my-limits.json`.

Useful options:

| Option | Use |
|---|---|
| `--agents 100 --rounds 10` | More simulated agents and rounds |
| `--burst-spans 20000` | A bigger burst for the ingest rate |
| `--report result.json` | Save the numbers as JSON |
| `--no-fail` | Only measure, for setting your own limits |
| `--cleanup` | Delete what earlier runs left (their organizations and traces) |

Each run leaves an experiment called `Load gate <id>` and its traces. They show up in the organization list of the test user only, but run `--cleanup` when you are done.

In GitHub, the same check runs every night and on demand (the **Load gate** workflow). It installs MemTrace with the Helm chart on a temporary cluster and keeps the report as an artifact.
