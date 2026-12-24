import type { EvalItem, EvalItemResult, EvaluatorArgs, ExperimentResult, RunKind, RunRepeat, Score } from "../../domain/evaluation.js";

/** A scoring function with a `name`: `Object.assign((args) => ..., { name: "mine" })`, a class instance with `name`, or a named function. */
export type Evaluator = ((args: EvaluatorArgs) => Score | Score[] | Promise<Score | Score[]>) & { readonly name: string };

/** What `runExperiment` accepts as an evaluator: a function with a `name`, or an object with `name` and `evaluate` (the judges). */
export type EvaluatorLike = Evaluator | { readonly name: string; evaluate(args: EvaluatorArgs): Score | Score[] | Promise<Score | Score[]> };

export type TaskFunction = (item: EvalItem) => unknown | Promise<unknown>;

export interface DatasetSource {
  /** The items to evaluate; called once per run. */
  fetch(): Promise<EvalItem[]> | EvalItem[];
  /** Whatever identifies exactly which data it returned; recorded on the result. Read after `fetch()`. */
  version?: string;
}

export interface ResultsSink {
  save(result: ExperimentResult): Promise<void> | void;
}

/**
 * A sink that receives results while the experiment runs, so a crash mid-run loses nothing already computed (ADR-034). Items
 * arrive as soon as they finish, NOT in dataset order, each with its position.
 */
export interface IncrementalResultsSink {
  /**
   * With `repeats > 1` it is called once per execution and also receives `repeat` (ADR-097). A run whose kind is not the
   * default `quality` (e.g. `redteam`) also receives `kind` (ADR-103); a sink that ignores it stores the run as `quality`.
   */
  start(args: { name: string; datasetVersion?: string; repeat?: RunRepeat; kind?: RunKind }): Promise<void> | void;
  add(index: number, result: EvalItemResult): Promise<void> | void;
  finish(result: ExperimentResult): Promise<void> | void;
}

/** A model's text reply that also carries the model id the provider actually served (ADR-043). */
export interface LLMReply {
  text: string;
  model?: string;
}

/**
 * What a judge, or `proposeFix`, needs to ask a model something (ADR-029, ADR-095): the smallest possible shape, so it works with
 * any vendor. There is no default provider in this SDK. `model` may expose the default model, which judges record on their score.
 */
export interface LLMClient {
  readonly model?: string;
  complete(args: { system: string; prompt: string; model?: string }): Promise<string | LLMReply>;
}

export const isIncremental = (sink: unknown): sink is IncrementalResultsSink =>
  typeof sink === "object" && sink !== null && "start" in sink && "add" in sink && "finish" in sink;

/** What `similarity` needs: turn texts into vectors, one per text and in the same order. */
export interface EmbeddingClient {
  embed(args: { texts: string[] }): Promise<number[][]>;
}
