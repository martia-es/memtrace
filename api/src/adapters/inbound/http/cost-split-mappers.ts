import type { CostSplitResponse } from "./contract";
import type { CostSplit } from "@/domain/cost-split";

export const toCostSplitResponse = (c: CostSplit): CostSplitResponse => ({
  groupBy: c.groupBy,
  range: { from: new Date(c.range.fromMs).toISOString(), to: new Date(c.range.toMs).toISOString() },
  items: c.items,
});
