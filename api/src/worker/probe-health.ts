/**
 * Worker de /health (ADR-053): una pasada por ejecución, pensada para un CronJob de Kubernetes cada minuto.
 * Se empaqueta con esbuild (`npm run build:worker`) porque la imagen de la API es un servidor Next `standalone`.
 * Raíz de composición propia, como `dependency-container.ts`: aquí se eligen los adapters y se lee el entorno.
 */
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";
import { configFromEnv as clickhouseConfigFromEnv, createReadOnlyClient } from "@/adapters/outbound/clickhouse/client";
import { PostgresAssistantRegistryRepository } from "@/adapters/outbound/postgres/postgres-assistant-registry-repository";
import { configFromEnv, createPool } from "@/adapters/outbound/postgres/client";
import { NoopEmailSender, ResendEmailSender } from "@/adapters/outbound/email/resend-email-sender";
import { PostgresAlertRepository } from "@/adapters/outbound/postgres/postgres-alert-repository";
import { DriftNotifier } from "@/application/drift-notifier";
import { HttpHealthProber } from "@/adapters/outbound/http/http-health-prober";
import { AssistantRegistryService } from "@/application/assistant-registry-service";
import { runHealthProbes, shouldAuditScopes, shouldSyncObserved } from "@/application/health-probe-runner";
import { ClickHouseScopeObservationSource } from "@/adapters/outbound/clickhouse/clickhouse-scope-observation-source";
import { PostgresApprovedScopeRepository } from "@/adapters/outbound/postgres/postgres-approved-scope-repository";
import { PostgresIdentityRepository } from "@/adapters/outbound/postgres/postgres-identity-repository";
import { PostgresPromptRepository } from "@/adapters/outbound/postgres/postgres-prompt-repository";
import { ApprovedScopeService } from "@/application/approved-scope-service";
import { ScopeFindingNotifier } from "@/application/scope-finding-notifier";
import { TraceQueryService } from "@/application/trace-query-service";

async function main() {
  const pool = createPool(configFromEnv());
  try {
    // las tools observadas salen de las trazas (ClickHouse), igual que en la API
    const clickhouse = clickhouseConfigFromEnv();
    const traces = new TraceQueryService(new ClickHouseTraceRepository(createReadOnlyClient(clickhouse), clickhouse.database, clickhouse.maxConcurrentQueries));
    const repository = new PostgresAssistantRegistryRepository(pool);
    const registry = new AssistantRegistryService(repository, {
      toolUsage: async (scope, from, to) => (await traces.getOverview({ scope, from, to })).byTool,
      connectionSpans: (scope, from, to) => traces.getConnectionSpans(scope, from, to),
    });
    const prober = new HttpHealthProber({
      timeoutMs: Number(process.env.HEALTH_PROBE_TIMEOUT_MS ?? 5000),
      allowPrivateNetworks: process.env.HEALTH_PROBE_ALLOW_PRIVATE_NETWORKS === "true",
    });
    const started = Date.now();
    const summary = await runHealthProbes(registry, prober);
    console.log(
      `[health-probe] probed=${summary.probed} changes=${summary.changes.length}${summary.pruned !== null ? ` pruned=${summary.pruned}` : ""} in ${Date.now() - started} ms`,
    );
    for (const c of summary.changes) console.log(`[health-probe] ${c.deploymentId}: ${c.from} -> ${c.to}`);

    // conexiones observadas: cada 10 minutos, o al momento con `--sync` (p. ej. `kubectl create job --from=cronjob/health-probe`)
    if (process.argv.includes("--sync") || shouldSyncObserved(new Date())) {
      const sync = await registry.syncAllObservedConnections();
      console.log(`[observed-sync] experiments=${sync.experiments} tools=${sync.observed} failed=${sync.failed}`);

      const resendApiKey = process.env.RESEND_API_KEY;
      const email = resendApiKey ? new ResendEmailSender(resendApiKey, process.env.EMAIL_FROM ?? "MemTrace <invites@memtrace.local>") : new NoopEmailSender();
      const appUrl = process.env.APP_URL ?? process.env.AUTH_URL ?? "http://localhost:3000";
      const drift = await new DriftNotifier(repository, new PostgresAlertRepository(pool), email, appUrl).run();
      if (drift.experiments > 0 || drift.failed > 0) console.log(`[drift] experiments=${drift.experiments} emails=${drift.emailed} failed=${drift.failed}`);

      // declarado contra desplegado (ADR-113): una vez al día recalcular los hashes; en cada pasada, comparar con las trazas
      const approved = new PostgresApprovedScopeRepository(pool);
      const scopes = new ApprovedScopeService(
        approved,
        new ClickHouseScopeObservationSource(createReadOnlyClient(clickhouse), clickhouse.database, clickhouse.maxConcurrentQueries),
        new PostgresIdentityRepository(pool),
        repository,
        new PostgresPromptRepository(pool),
      );
      if (process.argv.includes("--sync") || shouldAuditScopes(new Date())) {
        const audit = await scopes.auditAll();
        console.log(`[scope-audit] audited=${audit.audited} mutated=${audit.mutated}`);
      }
      const check = await scopes.checkAll();
      if (check.scopes > 0 || check.failed > 0) console.log(`[scope-check] scopes=${check.scopes} findings=${check.findings} failed=${check.failed}`);
      const notified = await new ScopeFindingNotifier(approved, new PostgresAlertRepository(pool), email, appUrl).run();
      if (notified.experiments > 0 || notified.failed > 0) console.log(`[scope-findings] experiments=${notified.experiments} emails=${notified.emailed} failed=${notified.failed}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("[health-probe] failed:", error);
  process.exit(1);
});
