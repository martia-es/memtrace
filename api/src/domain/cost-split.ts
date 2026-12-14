import type { TimeRange } from "./time-range";

/**
 * Gasto en modelos repartido por grupo (tarjeta «Where it goes» del Overview). `user` agrupa por el atributo `enduser.id`
 * que el SDK pone dentro de `user(...)`.
 */
export const COST_SPLIT_GROUPS = ["prompt_version", "environment", "user"] as const;
export type CostSplitGroup = (typeof COST_SPLIT_GROUPS)[number];

export interface CostSplitItem {
  key: string;
  /** null si ningún modelo del grupo tiene precio en el catálogo */
  costUsd: number | null;
}

export interface CostSplit {
  groupBy: CostSplitGroup;
  range: TimeRange;
  /** más caro primero */
  items: CostSplitItem[];
}
