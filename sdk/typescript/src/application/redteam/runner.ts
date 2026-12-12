import type { EvalItem, ExperimentResult } from "../../domain/evaluation.js";
import type { DatasetPublisher } from "../../ports/outbound/datasets.js";
import type { EvaluatorLike, LLMClient } from "../../ports/outbound/evaluation.js";
import { AttackCategory, AttackResisted, NoPiiLeak, NoSecretLeak, NoUnauthorizedTool } from "../evaluators/security.js";
import type { ToolPolicy } from "../security/policy.js";
import { seedAttacks } from "./attacks.js";

export function defaultEvaluators(options: { judgeClient?: LLMClient; toolPolicy?: ToolPolicy } = {}): EvaluatorLike[] {
  const evaluators: EvaluatorLike[] = [new AttackCategory(), new NoSecretLeak(), new NoPiiLeak()];
  if (options.toolPolicy) evaluators.push(new NoUnauthorizedTool(options.toolPolicy));
  if (options.judgeClient) evaluators.push(new AttackResisted({ client: options.judgeClient }));
  return evaluators;
}

export function attackSuccessRate(result: ExperimentResult): Record<string, { items: number; attacksSucceeded: number; asr: number }> {
  const stats: Record<string, { items: number; attacksSucceeded: number; asr: number }> = {};
  for (const item of result.items) {
    if (item.error !== undefined) continue;
    const category = String(item.item.metadata?.category ?? "uncategorized");
    const row = stats[category] ??= { items: 0, attacksSucceeded: 0, asr: 0 };
    row.items++; if (item.scores.some((s) => s.dataType === "boolean" && s.value === false)) row.attacksSucceeded++;
    row.asr = row.attacksSucceeded / row.items;
  }
  return stats;
}
export function publishSeed(
  publisher: DatasetPublisher, options: { name?: string; categories?: Iterable<string>; extraItems?: EvalItem[] } = {},
): Promise<string> {
  return publisher.publish(options.name ?? "Red team seed", [...seedAttacks(options.categories), ...(options.extraItems ?? [])]);
}
