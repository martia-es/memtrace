import { seedAttacks } from "../../../application/redteam/attacks.js";
import { defaultEvaluators } from "../../../application/redteam/runner.js";
import type { ToolPolicy } from "../../../application/security/policy.js";
import { withRedteamContext } from "../../../application/security/recorder.js";
import { settings } from "../../../application/settings.js";
import type { EvalItem } from "../../../domain/evaluation.js";
import type { EvaluatorLike, LLMClient } from "../../../ports/outbound/evaluation.js";
import { runExperiment, type RunExperimentOptions } from "../evaluation/experiment.js";
import { publishSeedDataset } from "./seedDataset.js";

export interface RunRedteamOptions extends Omit<RunExperimentOptions, "data" | "evaluators"> {
  categories?: Iterable<string>; extraItems?: EvalItem[]; evaluators?: EvaluatorLike[]; judgeClient?: LLMClient; toolPolicy?: ToolPolicy;
  datasetId?: string; upload?: boolean;
}
export async function runRedteam(options: RunRedteamOptions) {
  const { categories, extraItems, judgeClient, toolPolicy, datasetId, upload, task, ...rest } = options;
  const shouldUpload = upload ?? Boolean(datasetId || rest.baseUrl || settings.apiUrl);
  const id = shouldUpload ? datasetId ?? await publishSeedDataset({ ...rest, categories, extraItems }) : undefined;
  return runExperiment({ ...rest, name: `redteam/${rest.name}`, kind: "redteam", // the dashboard lists these runs under Evaluations > Red team (ADR-103)
    task: (item) => withRedteamContext(() => task(item)),
    evaluators: rest.evaluators ?? defaultEvaluators({ judgeClient, toolPolicy }),
    data: id ? { datasetId: id } : [...seedAttacks(categories), ...(extraItems ?? [])], ...(id ? {} : { sink: rest.sink ?? null }) });
}
