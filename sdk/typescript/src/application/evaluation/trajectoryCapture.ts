/**
 * Per-item capture of what the agent did (tool and LLM calls), so agent evaluators can score it (ADR-028). The runner opens a
 * `trajectoryScope` around each task; the tracing backend reports every span through `spanStarted` / `spanFinished`. A span
 * belongs to the scope it was opened in, or to the one of its parent span, so items running in parallel never mix.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { sc } from "../../domain/semconv.js";
import type { TrajectoryStep } from "../../domain/evaluation.js";

interface Bucket {
  traced: boolean;
  spans: string[];
  steps: Array<{ start: number; step: TrajectoryStep }>;
}

const scope = new AsyncLocalStorage<Bucket>();
const members = new Map<string, Bucket>();
const LLM_OPERATIONS = ["chat", "text_completion", "generate_content"];

/** Runs `fn` collecting the steps of everything traced inside it. `steps()` is undefined when nothing was traced. */
export async function trajectoryScope<T>(fn: (steps: () => TrajectoryStep[] | undefined) => Promise<T>): Promise<T> {
  const bucket: Bucket = { traced: false, spans: [], steps: [] };
  const steps = () => (bucket.traced ? [...bucket.steps].sort((a, b) => a.start - b.start).map((s) => s.step) : undefined);
  try {
    return await scope.run(bucket, () => fn(steps));
  } finally {
    for (const id of bucket.spans) members.delete(id); // spans that never ended
  }
}

export function spanStarted(spanId: string, parentId: string | undefined): void {
  const bucket = (parentId ? members.get(parentId) : undefined) ?? scope.getStore();
  if (!bucket) return;
  bucket.traced = true;
  bucket.spans.push(spanId);
  members.set(spanId, bucket);
}

export function spanFinished(spanId: string, attributes: Record<string, unknown>, start: number, failed: boolean): void {
  const bucket = members.get(spanId);
  if (!bucket) return;
  members.delete(spanId);
  const step = toStep(attributes, failed);
  if (step) bucket.steps.push({ start, step });
}

/** Tool arguments as a value: the captured text is JSON, sometimes of a string that is JSON itself. */
export function parseArguments(raw: unknown): unknown {
  let value = raw;
  for (let i = 0; i < 2 && typeof value === "string"; i++) {
    try { value = JSON.parse(value); } catch { break; }
  }
  // `trace` / `traceStep` capture the positional arguments: a tool taking one object is that object
  if (Array.isArray(value) && value.length === 1 && value[0] && typeof value[0] === "object" && !Array.isArray(value[0])) return value[0];
  return value;
}

function toStep(attributes: Record<string, unknown>, failed: boolean): TrajectoryStep | undefined {
  const operation = attributes[sc.GEN_AI_OPERATION_NAME];
  const kind = attributes[sc.MEMTRACE_STEP_TYPE];
  if (LLM_OPERATIONS.includes(operation as string) || kind === "llm") {
    const total = attributes[sc.GEN_AI_USAGE_TOTAL_TOKENS];
    const used = [attributes[sc.GEN_AI_USAGE_INPUT_TOKENS], attributes[sc.GEN_AI_USAGE_OUTPUT_TOKENS]].filter((u) => typeof u === "number") as number[];
    const tokens = typeof total === "number" ? total : used.length ? used.reduce((a, b) => a + b, 0) : undefined;
    return { kind: "llm", name: String(attributes[sc.GEN_AI_REQUEST_MODEL] ?? ""), failed, tokens };
  }
  const name = attributes[sc.GEN_AI_TOOL_NAME];
  if (name && (kind === "tool" || operation === "execute_tool")) {
    return { kind: "tool", name: String(name), arguments: parseArguments(attributes[sc.GEN_AI_TOOL_CALL_ARGUMENTS]), failed };
  }
  return undefined;
}
