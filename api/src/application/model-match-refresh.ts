import type { ModelMatchStore } from "@/application/ports/model-match-store";
import type { TraceRepository } from "@/application/ports/trace-repository";
import { matchCatalog } from "@/domain/model-quality";

/** Recalcula el cruce de precios con el ranking (ADR-025). Sin alguno de los dos catálogos no escribe: se conserva el último. */
export async function refreshModelMatches(catalogs: Pick<TraceRepository, "getModelPricing" | "getModelQuality">, store: ModelMatchStore): Promise<number> {
  const [pricing, arena] = await Promise.all([catalogs.getModelPricing(), catalogs.getModelQuality()]);
  if (pricing.length === 0 || arena.length === 0) return 0;
  const matches = matchCatalog(pricing.map((p) => p.modelId), arena);
  await store.save(matches);
  return matches.length;
}
