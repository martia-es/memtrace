import { describe, expect, it } from "vitest";
import type { ModelQualityRow } from "@/domain/model-quality";
import { summarizeUsage } from "@/domain/model-savings";
import { toPricingCatalog } from "@/domain/pricing";

const price = (modelId: string, provider: string, input: number, output: number) => ({ modelId, provider, inputPricePerToken: input, outputPricePerToken: output, source: "litellm", updatedAtMs: 0 });
const scored = (modelId: string, elo: number | null, stale = false): ModelQualityRow => ({
  modelId,
  modelKey: modelId,
  state: elo === null ? "none" : "matched",
  inUse: false,
  quality: elo === null ? null : { arenaName: modelId, elo, ci: 4, rank: 1, votes: 1, origin: "exact", stale },
  candidate: null,
  candidateCount: 0,
  via: null,
});
const usage = [{ model: "big", inputTokens: 100, outputTokens: 100, costUsd: 1000 }];
const run = (other: ReturnType<typeof price>, elo: number | null, stale = false) =>
  summarizeUsage(usage, toPricingCatalog([price("big", "acme", 3, 7), other]), [scored("big", 1450), scored(other.modelId, elo, stale)]);

describe("summarizeUsage", () => {
  it("suggests a cheaper model with similar quality and estimates the saving on the same tokens", () => {
    const { models, totals } = run(price("small", "acme", 1, 3), 1435);
    expect(models[0]!.alternative).toMatchObject({ modelId: "small", costUsd: 400 });
    expect(totals).toEqual({ costUsd: 1000, savingUsd: 600, withoutScore: 0 });
  });

  it.each([
    ["more than 15 Elo points worse", price("small", "acme", 1, 3), 1434, false],
    ["from a provider not in use", price("small", "other", 1, 3), 1450, false],
    ["without a score", price("small", "acme", 1, 3), null, false],
    ["no longer ranked", price("small", "acme", 1, 3), 1450, true],
    ["not cheaper for these tokens", price("small", "acme", 5, 5), 1460, false],
    ["without a price", price("small", "acme", 0, 0), 1460, false],
  ] as const)("does not suggest a model %s", (_name, other, elo, stale) => {
    expect(run(other, elo, stale).models[0]!.alternative).toBeNull();
  });

  it("merges dated copies and keeps unpriced models without cost", () => {
    const { models, totals } = summarizeUsage(
      [...usage, { model: "big-2026-01-01", inputTokens: 1, outputTokens: 0, costUsd: 3 }, { model: "local-model", inputTokens: 5, outputTokens: 5, costUsd: null }],
      toPricingCatalog([price("big", "acme", 3, 7)]),
      [],
    );
    expect(models.map((m) => [m.model, m.inputTokens, m.costUsd])).toEqual([["big", 101, 1003], ["local-model", 5, null]]);
    expect(totals.withoutScore).toBe(2);
  });
});
