import { describe, expect, it, vi } from "vitest";
import { CostSplitService } from "@/application/cost-split-service";
import type { CostSplitRepository } from "@/application/ports/cost-split-repository";
import { ValidationError } from "@/domain/errors";

const scope = { serviceName: "agent" } as never;
const repo = () => ({ costsFor: vi.fn().mockResolvedValue([]) }) satisfies CostSplitRepository;
const service = (r: CostSplitRepository) => new CostSplitService(r, () => 10 * 86_400_000);

describe("CostSplitService", () => {
  it("asks the repository for the chosen grouping over the resolved range", async () => {
    const r = repo();
    const s = await service(r).split(scope, { groupBy: "environment" });
    expect(r.costsFor).toHaveBeenCalledWith(expect.objectContaining({ groupBy: "environment", scope }));
    expect(s).toMatchObject({ groupBy: "environment", items: [] });
  });

  it("rejects an inverted range before touching the store", async () => {
    const r = repo();
    await expect(service(r).split(scope, { groupBy: "user", from: new Date(5000), to: new Date(1000) })).rejects.toBeInstanceOf(ValidationError);
    expect(r.costsFor).not.toHaveBeenCalled();
  });
});
