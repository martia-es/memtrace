import type { CostSplitGroup, CostSplitItem } from "@/domain/cost-split";
import type { TenantScope } from "@/domain/tenant";
import type { TimeRange } from "@/domain/time-range";

/** Coste de las trazas del servicio por grupo. ClickHouse. Lanza `RepositoryUnavailableError` si el almacén no responde. */
export interface CostSplitRepository {
  costsFor(query: TimeRange & { scope: TenantScope; groupBy: CostSplitGroup }): Promise<CostSplitItem[]>;
}
