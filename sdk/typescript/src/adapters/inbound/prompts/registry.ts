import { PromptRegistry } from "../../../application/prompts/registry.js";
import { settings } from "../../../application/settings.js";
import { getTracing } from "../../../ports/inbound/tracing.js";
import { FilePromptCache } from "../../outbound/files/promptCache.js";
import { HttpPromptClient } from "../../outbound/http/promptClient.js";

let registry: PromptRegistry | undefined;

/** The prompt registry of this process, built from the environment on first use. Without `MEMTRACE_API_URL` it serves each `default`. */
export function promptRegistry(): PromptRegistry {
  if (!registry) {
    const client = settings.apiUrl
      ? new HttpPromptClient({ baseUrl: settings.apiUrl, apiKey: settings.apiKey, timeoutMs: settings.promptTimeoutSeconds * 1000 })
      : undefined;
    const created = new PromptRegistry(client, {
      usage: client,
      cache: settings.promptCacheDir ? new FilePromptCache(settings.promptCacheDir) : undefined,
      annotate: (attributes) => getTracing().annotateCurrent(attributes),
      environment: settings.environment,
      refreshSeconds: settings.promptRefreshSeconds,
      usageSeconds: settings.promptUsageSeconds,
      allowOverride: settings.allowPromptOverride,
    });
    registry = created;
    getTracing().onShutdown(async () => { await created.shutdown(); if (registry === created) registry = undefined; });
  }
  return registry;
}
