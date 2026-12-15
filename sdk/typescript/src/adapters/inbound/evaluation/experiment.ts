/**
 * Offline evaluation: run your agent against a dataset and score its output, in your own process (ADR-027).
 *
 *     const result = await evaluation.runExperiment({
 *       data: [{ input: "2+2?", expectedOutput: "4" }],
 *       task: (item) => myAgent(item.input),
 *       evaluators: [evaluation.exactMatch],
 *       name: "smoke-test",
 *       sink: null,                    // keep the result in memory; do not touch MemTrace
 *     });
 *
 * `data` may also be a path to a `.json` / `.jsonl` file, a `DatasetSource`, or a MemTrace dataset id (`{ datasetId }`), whose
 * results are uploaded back to that dataset unless you pass your own `sink`.
 */
import { InMemoryDatasetSource } from "../../../application/evaluation/datasetSources.js";
import { checkKind, checkRepeats, runDataset, type ExperimentRun } from "../../../application/evaluation/runner.js";
import type { EvalItem, ExperimentResult, RepeatedExperimentResult } from "../../../domain/evaluation.js";
import type { DatasetSource } from "../../../ports/outbound/evaluation.js";
import { LocalFileDatasetSource } from "../../outbound/files/localDatasetSource.js";
import type { HttpOptions } from "../../outbound/http/client.js";
import { MemTraceDatasetSource, MemTraceResultsSink } from "../../outbound/http/evaluationApi.js";

export type DataInput = { datasetId: string; version?: string } | string | DatasetSource | Array<EvalItem | Record<string, any>>;

export interface RunExperimentOptions extends HttpOptions, Omit<ExperimentRun, "source" | "sink" | "repeats" | "kind"> {
  /** A MemTrace dataset (`{ datasetId, version? }`), a path to a `.json` / `.jsonl` file, a `DatasetSource` or plain rows. */
  data: DataInput;
  /** Where results go. Omitted, they upload only when `data` is a MemTrace dataset. `null` keeps them in memory. */
  sink?: ExperimentRun["sink"];
  /**
   * Run the whole experiment this many times (1-10, default 1) in one call, under identical conditions, to measure how much the
   * result moves when nothing changes (ADR-097). With 1 you get an `ExperimentResult`; with more, a `RepeatedExperimentResult`.
   * Each execution is uploaded as its own run and the dashboard groups them. Multiplies time and tokens by `repeats`.
   */
  repeats?: number;
  /** Kind of run (ADR-103), shown as a badge in the dashboard and used to filter runs: `quality` (default) or `redteam` (`redteam.runRedteam` sets it for you). */
  kind?: ExperimentRun["kind"];
}

const isSource = (data: unknown): data is DatasetSource => typeof data === "object" && data !== null && "fetch" in data;

/** Runs `task` against every item of `data` and scores each output with `evaluators`. */
export async function runExperiment(options: RunExperimentOptions & { repeats?: 1 }): Promise<ExperimentResult>;
export async function runExperiment(options: RunExperimentOptions & { repeats: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 }): Promise<RepeatedExperimentResult>;
export async function runExperiment(options: RunExperimentOptions): Promise<ExperimentResult | RepeatedExperimentResult>;
export async function runExperiment(options: RunExperimentOptions): Promise<ExperimentResult | RepeatedExperimentResult> {
  const { data } = options;
  checkRepeats(options.repeats ?? 1);
  checkKind(options.kind ?? "quality");
  const http: HttpOptions = { baseUrl: options.baseUrl, apiKey: options.apiKey, fetch: options.fetch, timeoutMs: options.timeoutMs };

  let source: DatasetSource;
  let sink = options.sink;
  if (typeof data === "object" && data !== null && !Array.isArray(data) && "datasetId" in data) {
    source = new MemTraceDatasetSource(data.datasetId, { ...http, version: data.version });
    if (sink === undefined) sink = new MemTraceResultsSink(data.datasetId, { ...http, version: data.version });
  } else if (typeof data === "string") {
    source = new LocalFileDatasetSource(data);
  } else if (isSource(data)) {
    source = data;
  } else {
    source = new InMemoryDatasetSource(data);
  }
  const { task, evaluators, name, maxWorkers, repeats, kind } = options;
  return runDataset({ source, sink, task, evaluators, name, maxWorkers, repeats, kind });
}
