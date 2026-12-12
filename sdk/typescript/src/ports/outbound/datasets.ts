import type { EvalItem } from "../../domain/evaluation.js";

/** Creates a dataset in MemTrace with the given items and returns its id. */
export interface DatasetPublisher {
  publish(name: string, items: EvalItem[]): Promise<string>;
}
