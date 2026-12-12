import { publishSeed } from "../../../application/redteam/runner.js";
import type { EvalItem } from "../../../domain/evaluation.js";
import type { HttpOptions } from "../../outbound/http/client.js";
import { HttpDatasetPublisher } from "../../outbound/http/evaluationApi.js";

export async function publishSeedDataset(
  options: HttpOptions & { name?: string; categories?: Iterable<string>; extraItems?: EvalItem[] } = {},
): Promise<string> {
  return publishSeed(new HttpDatasetPublisher(options), options);
}
