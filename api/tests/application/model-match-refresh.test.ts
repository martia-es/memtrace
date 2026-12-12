import { describe, expect, it } from "vitest";
import { refreshModelMatches } from "@/application/model-match-refresh";
import type { ArenaModel, ModelMatch } from "@/domain/model-quality";
import type { ModelPricing } from "@/domain/pricing";

const run = async (pricingIds: string[], arenaNames: string[]) => {
  const saved: ModelMatch[][] = [];
  const count = await refreshModelMatches(
    {
      getModelPricing: async () => pricingIds.map((modelId) => ({ modelId }) as ModelPricing),
      getModelQuality: async () => arenaNames.map((modelName) => ({ modelName, voteCount: 1 }) as ArenaModel),
    },
    { save: async (matches) => void saved.push(matches) },
  );
  return { count, saved };
};

describe("refreshModelMatches", () => {
  it("saves one match per model key", async () => {
    const { count, saved } = await run(["gpt-5.2", "azure/gpt-5.2"], ["gpt-5.2"]);
    expect(count).toBe(1);
    expect(saved).toEqual([[{ modelKey: "gpt-5.2", exactName: "gpt-5.2", candidateNames: [] }]]);
  });

  it.each([
    ["the price catalog", [], ["gpt-5.2"]],
    ["the leaderboard", ["gpt-5.2"], []],
  ])("keeps the stored table when %s is empty", async (_what, pricing, arena) => {
    expect(await run(pricing, arena)).toEqual({ count: 0, saved: [] });
  });
});
