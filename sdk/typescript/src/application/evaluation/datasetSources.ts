import { toItem } from "../../domain/dataset.js";
import type { EvalItem } from "../../domain/evaluation.js";
import type { DatasetSource } from "../../ports/outbound/evaluation.js";

export class InMemoryDatasetSource implements DatasetSource {
  constructor(private readonly rows: Array<EvalItem | Record<string, any>>) {}
  fetch(): EvalItem[] {
    return this.rows.map((row) => toItem(row as Record<string, any>));
  }
}
