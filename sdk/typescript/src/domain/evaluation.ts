/**
 * Value objects of offline evaluation (ADR-027, ADR-028, ADR-095). Plain on purpose: no MemTrace type leaks into an
 * evaluator or a task, so they stay portable outside MemTrace. Property names are camelCase; on the wire they are the same
 * as in the Python SDK.
 */
export type ScoreDataType = "numeric" | "boolean" | "categorical";
export type ScoreSource = "human" | "code" | "llm_judge";

/** One evaluator's verdict on one item. `dataType` should match the type of `value`. */
export interface Score {
  name: string;
  value: number | boolean | string;
  dataType: ScoreDataType;
  source?: ScoreSource; // default "code"
  comment?: string;
  /** Identity of the judge behind an `llm_judge` score (ADR-043). */
  judgeModel?: string;
  /** Fingerprints the rubric template, so it only changes when the judge itself changes. */
  judgePromptHash?: string;
}

/** One row of a dataset: what to feed the agent and, optionally, what to expect back. */
export interface EvalItem {
  input: unknown;
  expectedOutput?: unknown;
  metadata?: Record<string, unknown>;
}

/** The outcome of one item. `error` is set (and `scores` empty) when the task itself threw. */
export interface EvalItemResult {
  item: EvalItem;
  output?: unknown;
  traceId?: string;
  scores: Score[];
  error?: string;
}

export interface ScoreSummary {
  name: string;
  dataType: ScoreDataType;
  count: number;
  /** Share of `true` of a boolean evaluator. */
  passRate?: number;
  /** Mean of a numeric evaluator. */
  average?: number;
}

/**
 * Execution `index` (1..`total`) of an experiment launched with `repeats: total` (ADR-097). All executions of one call share
 * `groupId`: same code, dataset version and evaluators, so any difference between them is noise, not a change you made.
 */
export interface RunRepeat {
  groupId: string;
  index: number;
  total: number;
}

/** Kind of an evaluation run (ADR-103): the API validates the same closed list. A new kind is added here, in the API and in the dashboard. */
export const RUN_KINDS = ["quality", "redteam"] as const;
export type RunKind = (typeof RUN_KINDS)[number];
export const DEFAULT_RUN_KIND: RunKind = "quality";

export class ExperimentResult {
  constructor(
    readonly name: string,
    readonly items: EvalItemResult[],
    readonly datasetVersion?: string,
    readonly repeat?: RunRepeat,
    /** `quality` unless `runExperiment({ kind })` said otherwise (ADR-103). */
    readonly kind: RunKind = DEFAULT_RUN_KIND,
  ) {}

  /** Items whose task threw (they have no scores). */
  get errorCount(): number {
    return this.items.filter((r) => r.error !== undefined).length;
  }

  /** Per-evaluator aggregate over every item, computed locally. */
  summary(): ScoreSummary[] {
    const grouped = new Map<string, Score[]>();
    for (const result of this.items) {
      for (const score of result.scores) {
        const key = JSON.stringify([score.name, score.dataType]);
        grouped.set(key, [...(grouped.get(key) ?? []), score]);
      }
    }
    return [...grouped.values()].map((scores) => {
      const { name, dataType } = scores[0]!;
      const summary: ScoreSummary = { name, dataType, count: scores.length };
      if (dataType === "boolean") summary.passRate = scores.filter((s) => s.value === true).length / scores.length;
      if (dataType === "numeric") {
        const numbers = scores.map((s) => s.value).filter((v): v is number => typeof v === "number");
        if (numbers.length > 0) summary.average = numbers.reduce((a, b) => a + b, 0) / numbers.length;
      }
      return summary;
    });
  }
}

/** One thing the agent did: a tool call or an LLM call. */
export interface TrajectoryStep {
  kind: "tool" | "llm";
  name: string;
  /** A tool's parsed arguments; undefined when content capture is off. */
  arguments?: unknown;
  failed?: boolean;
  /** Input plus output tokens of an LLM call. */
  tokens?: number;
}

/** What happened while the task ran. `steps` is undefined when nothing was traced (no `initTracer()`). */
export interface Trajectory {
  durationSeconds: number;
  steps?: TrajectoryStep[];
}

/** What an evaluator receives (by property). Use only the ones you need. */
export interface EvaluatorArgs {
  input: unknown;
  output: unknown;
  expectedOutput?: unknown;
  metadata?: Record<string, unknown>;
  traceId?: string;
  /** Chunks the retriever returned while the task ran (ADR-045). */
  retrievedChunks: RetrievedChunk[];
  /** Tool and LLM calls, and duration, of the task (agent evaluators). */
  trajectory?: Trajectory;
}

export interface RetrievedChunk {
  text: string;
  id?: string | number;
  source?: string;
  score?: number;
}

/** One evaluator across the executions of a repeated run (ADR-097): each execution's aggregate, their mean and their noise. */
export interface RepeatedScoreSummary {
  name: string;
  dataType: ScoreDataType;
  /** Pass rate (boolean) or average (numeric) of each execution; `undefined` where the evaluator produced nothing. */
  values: Array<number | undefined>;
  mean?: number;
  /** Sample standard deviation of `values`: how much the result moves when nothing changes. Needs 2+ values; rough with 2 or 3. */
  noise?: number;
}

/** The outcome of `runExperiment({ repeats: N })` with N > 1: N executions under identical conditions (ADR-097). */
export class RepeatedExperimentResult {
  constructor(readonly name: string, readonly executions: ExperimentResult[], readonly datasetVersion?: string) {}

  /** Per-evaluator mean and noise across executions, computed locally. Categorical evaluators are skipped. */
  summary(): RepeatedScoreSummary[] {
    const perExecution = this.executions.map((e) => new Map(e.summary().map((s) => [JSON.stringify([s.name, s.dataType]), s])));
    const keys = new Map<string, { name: string; dataType: ScoreDataType }>();
    for (const e of this.executions) for (const s of e.summary()) keys.set(JSON.stringify([s.name, s.dataType]), { name: s.name, dataType: s.dataType });
    return [...keys.entries()]
      .filter(([, k]) => k.dataType !== "categorical")
      .sort(([, a], [, b]) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .map(([key, { name, dataType }]) => {
        const values = perExecution.map((m) => { const s = m.get(key); return s === undefined ? undefined : dataType === "boolean" ? s.passRate : s.average; });
        const present = values.filter((v): v is number => v !== undefined);
        const mean = present.length > 0 ? present.reduce((a, b) => a + b, 0) / present.length : undefined;
        const noise = present.length >= 2 && mean !== undefined ? Math.sqrt(present.reduce((a, v) => a + (v - mean) ** 2, 0) / (present.length - 1)) : undefined;
        return { name, dataType, values, mean, noise };
      });
  }
}
