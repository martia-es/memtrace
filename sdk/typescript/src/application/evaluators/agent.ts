/**
 * Evaluators of what the agent did: tool calls, loops, errors, steps, latency and tokens. All read `trajectory`, which
 * `runExperiment` fills from the spans traced while the task ran. Without a tracer only `maxLatency` can score.
 */
import { isDeepStrictEqual } from "node:util";
import { evaluator } from "./basic.js";
import type { Score, Trajectory, TrajectoryStep } from "../../domain/evaluation.js";
import type { Evaluator } from "../../ports/outbound/evaluation.js";

export const DEFAULT_EXPECTED_KEY = "expected_tools";

let warned = false;

function stepsOf(trajectory: Trajectory | undefined): TrajectoryStep[] | undefined {
  if (trajectory?.steps) return trajectory.steps;
  if (!warned) {
    warned = true;
    console.warn("[MemTrace] agent evaluators need initTracer() before runExperiment: no score given");
  }
  return undefined;
}

const score = (name: string, value: boolean, comment?: string): Score[] => [{ name, value, dataType: "boolean", comment }];

type Expected = string | { name: string; arguments?: Record<string, unknown> };

export interface ToolCallsOptions {
  /** Also require the expected order. */
  ordered?: boolean;
  /** No extra call and no extra argument. */
  strict?: boolean;
  expectedKey?: string;
}

/** `tool_calls`: were the tools in `metadata.expected_tools` called? Items without them get no score. */
export function toolCalls({ ordered = false, strict = false, expectedKey = DEFAULT_EXPECTED_KEY }: ToolCallsOptions = {}): Evaluator {
  const matches = (wanted: { name: string; arguments?: Record<string, unknown> }, call: TrajectoryStep): boolean => {
    if (wanted.name !== call.name) return false;
    const args = wanted.arguments;
    if (args === undefined) return true;
    if (call.arguments === undefined || call.arguments === null) throw new Error(`the arguments of '${call.name}' were not captured (MEMTRACE_CAPTURE_CONTENT=false?)`);
    if (typeof call.arguments !== "object" || call.arguments === null) return false;
    const actual = call.arguments as Record<string, unknown>;
    if (strict && !isDeepStrictEqual(new Set(Object.keys(actual)), new Set(Object.keys(args)))) return false;
    return Object.entries(args).every(([k, v]) => k in actual && isDeepStrictEqual(actual[k], v));
  };

  return evaluator("tool_calls", ({ metadata, trajectory }) => {
    const expected = metadata?.[expectedKey] as Expected[] | undefined;
    if (expected === undefined || expected === null) return [];
    const steps = stepsOf(trajectory);
    if (!steps) return [];
    const wanted = expected.map((e) => (typeof e === "string" ? { name: e } : e));
    const calls = steps.filter((s) => s.kind === "tool");
    const fits = wanted.map((w) => calls.map((c) => matches(w, c)));
    let ok = ordered ? inOrder(fits) : anyOrder(fits);
    if (strict && calls.length !== wanted.length) ok = false;
    return score("tool_calls", ok, ok ? undefined : `called: ${calls.map((c) => c.name).join(", ") || "no tool"}`);
  });
}

function inOrder(fits: boolean[][]): boolean {
  let position = 0;
  for (const row of fits) {
    const found = row.indexOf(true, position);
    if (found < 0) return false;
    position = found + 1;
  }
  return true;
}

/** Every expected call gets a different real one (bipartite matching). */
function anyOrder(fits: boolean[][]): boolean {
  const taken = new Map<number, number>();
  const assign = (wanted: number, seen: Set<number>): boolean =>
    fits[wanted]!.some((ok, call) => {
      if (!ok || seen.has(call)) return false;
      seen.add(call);
      const owner = taken.get(call);
      if (owner !== undefined && !assign(owner, seen)) return false;
      taken.set(call, wanted);
      return true;
    });
  return fits.every((_, wanted) => assign(wanted, new Set()));
}

const stable = (value: unknown): string =>
  JSON.stringify(value, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v)) ?? "";

/** `no_tool_loops`: no tool was called more than `maxRepeats` times with the same arguments. */
export function noToolLoops({ maxRepeats = 3 }: { maxRepeats?: number } = {}): Evaluator {
  if (maxRepeats < 1) throw new RangeError("maxRepeats must be >= 1");
  return evaluator("no_tool_loops", ({ trajectory }) => {
    const steps = stepsOf(trajectory);
    if (!steps) return [];
    const counts = new Map<string, { name: string; count: number }>();
    for (const s of steps.filter((s) => s.kind === "tool")) {
      const key = `${s.name}\x00${stable(s.arguments)}`;
      counts.set(key, { name: s.name, count: (counts.get(key)?.count ?? 0) + 1 });
    }
    const worst = [...counts.values()].filter((c) => c.count > maxRepeats).map((c) => `${c.name} x${c.count}`);
    return score("no_tool_loops", worst.length === 0, worst.join(", ") || undefined);
  });
}

/** `no_tool_errors`: no tool call failed. */
export const noToolErrors = evaluator("no_tool_errors", ({ trajectory }) => {
  const steps = stepsOf(trajectory);
  if (!steps) return [];
  const failed = steps.filter((s) => s.kind === "tool" && s.failed).map((s) => s.name);
  return score("no_tool_errors", failed.length === 0, failed.length ? `failed: ${failed.join(", ")}` : undefined);
});

/** `max_steps`: at most `limit` tool and LLM calls. */
export function maxSteps(limit: number): Evaluator {
  return evaluator("max_steps", ({ trajectory }) => {
    const steps = stepsOf(trajectory);
    return steps ? score("max_steps", steps.length <= limit, `${steps.length} steps`) : [];
  });
}

/** `max_latency`: the task took at most `seconds`. Works without a tracer. */
export function maxLatency({ seconds }: { seconds: number }): Evaluator {
  return evaluator("max_latency", ({ trajectory }) =>
    trajectory ? score("max_latency", trajectory.durationSeconds <= seconds, `${trajectory.durationSeconds.toFixed(2)} s`) : []);
}

/** `max_tokens`: the LLM calls used at most `limit` tokens (input plus output). No score without token counts. */
export function maxTokens(limit: number): Evaluator {
  return evaluator("max_tokens", ({ trajectory }) => {
    const used = (stepsOf(trajectory) ?? []).flatMap((s) => (s.kind === "llm" && s.tokens !== undefined ? [s.tokens] : []));
    if (!used.length) return [];
    const total = used.reduce((a, b) => a + b, 0);
    return score("max_tokens", total <= limit, `${total} tokens`);
  });
}
