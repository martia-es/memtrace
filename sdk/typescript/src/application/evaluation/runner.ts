import { randomUUID } from "node:crypto";
import {
  DEFAULT_RUN_KIND, ExperimentResult, RepeatedExperimentResult, RUN_KINDS, type EvalItem, type EvalItemResult, type RetrievedChunk, type RunKind, type RunRepeat, type Score, type Trajectory,
} from "../../domain/evaluation.js";
import { getTracing } from "../../ports/inbound/tracing.js";
import {
  isIncremental, type DatasetSource, type Evaluator, type EvaluatorLike, type IncrementalResultsSink, type ResultsSink, type TaskFunction,
} from "../../ports/outbound/evaluation.js";
import { retrievalScope } from "./retrievalCapture.js";
import { trajectoryScope } from "./trajectoryCapture.js";

/** The sink failed to persist the results. The experiment itself finished: `result` has everything. */
export class ResultsUploadError extends Error {
  constructor(message: string, readonly result: ExperimentResult) {
    super(message);
    this.name = "ResultsUploadError";
  }
}

export interface ExperimentRun {
  source: DatasetSource;
  task: TaskFunction;
  evaluators: EvaluatorLike[];
  name: string;
  sink?: ResultsSink | IncrementalResultsSink | null;
  maxWorkers?: number;
  repeats?: number;
  /** Kind of run (ADR-103): `quality` (default) or `redteam`. Anything else throws a `RangeError`. */
  kind?: RunKind;
}

export const MAX_REPEATS = 10;

export function checkKind(kind: string): void {
  if (!(RUN_KINDS as readonly string[]).includes(kind)) {
    throw new RangeError(`kind must be one of ${RUN_KINDS.join(", ")}; got ${JSON.stringify(kind)}`);
  }
}

export function checkRepeats(repeats: number): void {
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > MAX_REPEATS) {
    throw new RangeError(`repeats must be an integer between 1 and ${MAX_REPEATS}; got ${JSON.stringify(repeats)}`);
  }
}

const asEvaluator = (e: EvaluatorLike): Evaluator =>
  typeof e === "function" ? e : (Object.defineProperty((args) => e.evaluate(args), "name", { value: e.name }) as Evaluator);

async function runItem(item: EvalItem, task: TaskFunction, evaluators: Evaluator[]): Promise<EvalItemResult> {
  const tracing = getTracing();
  let traceId: string | undefined;
  let output: unknown;
  const chunksOf = { current: [] as RetrievedChunk[] };
  let trajectory: Trajectory | undefined;
  try {
    await trajectoryScope((steps) => retrievalScope(async (chunks) => {
      chunksOf.current = chunks;
      let duration = 0;
      const call = async () => {
        traceId = tracing.currentTraceId();
        const started = performance.now();
        output = await task(item);
        duration = (performance.now() - started) / 1000;
      };
      // one root step (`eval.item`) per item, so its trace id links the run to latency, tokens and cost (ADR-044)
      if (tracing.isTracing()) await tracing.withStep("eval.item", "chain", call);
      else await call();
      trajectory = { durationSeconds: duration, steps: steps() };
    }));
  } catch (error) {
    return { item, error: error instanceof Error ? error.message : String(error), traceId, scores: [] };
  }

  const scores: Score[] = [];
  for (const evaluator of evaluators) {
    try {
      const result = await evaluator({
        input: item.input, output, expectedOutput: item.expectedOutput, metadata: item.metadata, traceId,
        retrievedChunks: chunksOf.current, trajectory,
      });
      scores.push(...(Array.isArray(result) ? result : [result]));
    } catch (error) {
      // one bad evaluator never blanks the row
      scores.push({ name: evaluator.name, value: error instanceof Error ? error.message : String(error), dataType: "categorical", source: "code", comment: "evaluator raised" });
    }
  }
  return { item, output, traceId, scores };
}

/** Runs `task` against every item of `source` and scores each output with `evaluators`. */
export async function runDataset(run: ExperimentRun): Promise<ExperimentResult | RepeatedExperimentResult> {
  const { source, task, evaluators, name, sink, maxWorkers = 4, repeats = 1, kind = DEFAULT_RUN_KIND } = run;
  checkRepeats(repeats);
  checkKind(kind);
  const resolved = evaluators.map(asEvaluator);
  const items = await source.fetch(); // read once: every execution sees exactly the same items
  const datasetVersion = source.version;
  const incremental = isIncremental(sink) ? sink : undefined;

  const groupId = randomUUID();
  const executions: ExperimentResult[] = [];
  for (let index = 1; index <= repeats; index++) {
    const repeat: RunRepeat | undefined = repeats > 1 ? { groupId, index, total: repeats } : undefined;
    executions.push(await executeOnce(items, datasetVersion, task, resolved, name, sink, incremental, maxWorkers, repeat, kind));
  }
  return repeats === 1 ? executions[0]! : new RepeatedExperimentResult(name, executions, datasetVersion);
}

async function executeOnce(
  items: EvalItem[], datasetVersion: string | undefined, task: TaskFunction, resolved: Evaluator[], name: string,
  sink: ResultsSink | IncrementalResultsSink | null | undefined, incremental: IncrementalResultsSink | undefined,
  maxWorkers: number, repeat: RunRepeat | undefined, kind: RunKind,
): Promise<ExperimentResult> {
  if (incremental) {
    // `repeat` and a non-default `kind` are only passed when they apply, so a sink written before them keeps working
    await incremental.start({ name, datasetVersion, ...(repeat ? { repeat } : {}), ...(kind !== DEFAULT_RUN_KIND ? { kind } : {}) });
  }

  const results: EvalItemResult[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (let index = next++; index < items.length; index = next++) {
      results[index] = await runItem(items[index]!, task, resolved);
      if (incremental) {
        try { await incremental.add(index, results[index]!); } catch { /* the experiment continues */ }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(maxWorkers, items.length)) }, worker));

  const result = new ExperimentResult(name, results, datasetVersion, repeat, kind);
  try {
    if (incremental) await incremental.finish(result);
    else if (sink && "save" in sink) await sink.save(result);
  } catch (error) {
    throw new ResultsUploadError(`experiment ${JSON.stringify(name)} finished but its results could not be saved: ${(error as Error).message}`, result);
  }
  return result;
}
