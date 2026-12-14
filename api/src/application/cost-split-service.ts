import type { CostSplitRepository } from "@/application/ports/cost-split-repository";
import type { CostSplit, CostSplitGroup } from "@/domain/cost-split";
import type { TenantScope } from "@/domain/tenant";
import { resolveTimeRange } from "@/domain/time-range";

/** Reparto del gasto del agente. La ruta ya comprobó que se puede leer el agente. */
export class CostSplitService {
  constructor(
    private readonly repository: CostSplitRepository,
    private readonly now: () => number = Date.now,
  ) {}

  async split(scope: TenantScope, input: { groupBy: CostSplitGroup; from?: Date; to?: Date }): Promise<CostSplit> {
    const range = resolveTimeRange(input, this.now());
    const items = await this.repository.costsFor({ ...range, scope, groupBy: input.groupBy });
    return { groupBy: input.groupBy, range, items };
  }
}
