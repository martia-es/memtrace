/**
 * Gasto por modelo en uso y alternativa más barata de calidad parecida (ADR-025). Funciones puras.
 *
 * El ahorro aplica a los mismos tokens de entrada y salida el precio del otro modelo: es una estimación, no promete que el
 * modelo nuevo gaste lo mismo ni que responda igual de bien.
 */
import { candidateBase, modelKey, squash, type ModelQualityRow, type QualityState } from "./model-quality";
import { costOf, type ModelPricing, type PricingCatalog } from "./pricing";

/** Cuántos puntos de Elo menos que el actual sigue siendo «calidad parecida». */
export const SIMILAR_ELO_MARGIN = 15;

export interface TokenUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** gasto con el precio de su momento (fijado en cada span); `null` si ninguna llamada tiene precio */
  costUsd: number | null;
}

export interface PricedModel {
  modelId: string;
  provider: string;
  inputPricePerToken: number;
  outputPricePerToken: number;
  elo: number | null;
  costUsd: number | null;
}

export interface UsedModel {
  /** el nombre con más tokens de los que comparten modelo (copias con fecha o prefijo) */
  model: string;
  /** clave para decidir la coincidencia con Arena */
  modelKey: string;
  provider: string | null;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  inputPricePerToken: number | null;
  outputPricePerToken: number | null;
  elo: number | null;
  state: QualityState;
  alternative: (PricedModel & { elo: number; costUsd: number }) | null;
}

export interface UsageSummary {
  models: UsedModel[];
  totals: { costUsd: number; savingUsd: number; withoutScore: number };
}

const groupKey = (name: string): string => squash(candidateBase(modelKey(name), true).base);
const isPlain = (id: string): boolean => !id.includes("/") && squash(modelKey(id)) === groupKey(id);

/** La fila del catálogo que pone el precio: el id exacto o, ignorando prefijo y fecha, la que no los lleva. */
function priceRow(model: string, catalog: PricingCatalog, byKey: ReadonlyMap<string, ModelPricing>): ModelPricing | undefined {
  return catalog.get(model) ?? byKey.get(groupKey(model));
}

export function summarizeUsage(usage: readonly TokenUsage[], catalog: PricingCatalog, quality: readonly ModelQualityRow[]): UsageSummary {
  const byKey = new Map<string, ModelPricing>();
  for (const row of catalog.values()) {
    const k = groupKey(row.modelId);
    const known = byKey.get(k);
    if (!known || (isPlain(row.modelId) && !isPlain(known.modelId))) byKey.set(k, row);
  }
  const qualityById = new Map(quality.map((q) => [q.modelId, q]));

  const groups = new Map<string, TokenUsage & { top: number }>();
  for (const u of usage) {
    const k = groupKey(u.model);
    const tokens = u.inputTokens + u.outputTokens;
    const g = groups.get(k);
    if (!g) groups.set(k, { ...u, top: tokens });
    else {
      g.inputTokens += u.inputTokens;
      g.outputTokens += u.outputTokens;
      if (u.costUsd !== null) g.costUsd = (g.costUsd ?? 0) + u.costUsd;
      if (tokens > g.top) {
        g.top = tokens;
        g.model = u.model;
      }
    }
  }

  const rows = [...groups.values()].map((g) => {
    const price = priceRow(g.model, catalog, byKey);
    const q = price ? qualityById.get(price.modelId) : undefined;
    // `costUsd` es lo gastado; `todayUsd`, lo que costarían esos tokens hoy, solo para comparar con otros modelos
    return { g, price, q, costUsd: g.costUsd, todayUsd: costOf(g.model, g.inputTokens, g.outputTokens, catalog) };
  });
  const providers = new Set(rows.flatMap((r) => (r.price ? [r.price.provider] : [])));
  // con puntuación vigente, precio de entrada y salida, y de un proveedor que ya se usa
  const offers = [...catalog.values()].flatMap((p) => {
    const q = qualityById.get(p.modelId)?.quality;
    return q && !q.stale && providers.has(p.provider) && p.inputPricePerToken > 0 && p.outputPricePerToken > 0 ? [{ p, elo: q.elo }] : [];
  });

  const models = rows.map(({ g, price, q, costUsd, todayUsd }): UsedModel => {
    const elo = q?.quality?.elo ?? null;
    let alternative: UsedModel["alternative"] = null;
    if (elo !== null && costUsd !== null && costUsd > 0 && todayUsd !== null && todayUsd > 0) {
      for (const { p, elo: other } of offers) {
        if (other < elo - SIMILAR_ELO_MARGIN || groupKey(p.modelId) === groupKey(g.model)) continue;
        const cost = g.inputTokens * p.inputPricePerToken + g.outputTokens * p.outputPricePerToken;
        if (cost >= todayUsd) continue;
        if (alternative && (cost > alternative.costUsd || (cost === alternative.costUsd && other <= alternative.elo))) continue;
        alternative = { modelId: p.modelId, provider: p.provider, inputPricePerToken: p.inputPricePerToken, outputPricePerToken: p.outputPricePerToken, elo: other, costUsd: cost };
      }
    }
    // la proporción de ahorro es la de los precios de hoy, aplicada a lo gastado: el ahorro nunca supera el gasto
    if (alternative) alternative = { ...alternative, costUsd: costUsd! * (alternative.costUsd / todayUsd!) };
    return {
      model: g.model,
      modelKey: q?.modelKey ?? modelKey(g.model),
      provider: price?.provider ?? null,
      inputTokens: g.inputTokens,
      outputTokens: g.outputTokens,
      costUsd,
      inputPricePerToken: price?.inputPricePerToken ?? null,
      outputPricePerToken: price?.outputPricePerToken ?? null,
      elo,
      state: q?.state ?? "none",
      alternative,
    };
  });
  models.sort((a, b) => (b.costUsd ?? 0) - (a.costUsd ?? 0) || a.model.localeCompare(b.model));

  return {
    models,
    totals: {
      costUsd: models.reduce((sum, m) => sum + (m.costUsd ?? 0), 0),
      savingUsd: models.reduce((sum, m) => sum + (m.alternative ? m.costUsd! - m.alternative.costUsd : 0), 0),
      withoutScore: models.filter((m) => m.elo === null).length,
    },
  };
}
