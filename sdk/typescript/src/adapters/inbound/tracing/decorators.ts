import { stepInputAttributes, stepOutputAttributes } from "../../../domain/attributes.js";
import { sc, type StepType } from "../../../domain/semconv.js";
import { getTracing, type Step } from "../../../ports/inbound/tracing.js";
import { documentAdapters } from "./documents.js";
import { recordRetrievedChunks } from "./llmCalls.js";
import { capture, capturesContent, withStep } from "./steps.js";

/**
 * Wraps a function so each call is a step; unless `MEMTRACE_CAPTURE_CONTENT=false` it records its arguments and result.
 */
export function traceStep<A extends unknown[], R>(
  fn: (...args: A) => R, options: { name?: string; stepType?: StepType } = {},
): (...args: A) => R {
  const name = options.name ?? (fn.name || "step");
  const stepType = options.stepType ?? "chain";
  return (...args: A): R =>
    withStep(name, stepType, (step) => {
      if (capturesContent()) step.setAttributes(stepInputAttributes(stepType, name, capture(args)));
      const output = (value: unknown) => {
        if (capturesContent()) step.setAttributes(stepOutputAttributes(stepType, capture(value)));
      };
      const result = fn(...args);
      if (result instanceof Promise) return result.then((value) => { output(value); return value; }) as R;
      output(result);
      return result;
    });
}

function recordGuardrail(step: Step, verdict: unknown): void {
  if (!verdict || typeof verdict !== "object" || !("blocked" in verdict) || typeof verdict.blocked !== "boolean") return;
  step.setAttributes({ "guardrail.blocked": verdict.blocked });
  if (!verdict.blocked) return;
  const reason = "reason" in verdict && typeof verdict.reason === "string" ? verdict.reason : undefined;
  getTracing().withStep("guardrail.blocked", "guardrail.blocked", () => {}, reason ? { "guardrail.check": reason } : {});
}

function recordRetrieval(step: Step, result: unknown): void {
  const raw = result && typeof result === "object" && "documents" in result ? result.documents : result;
  if (!Array.isArray(raw)) return;
  const docs = raw.map((item) => { const adapter = documentAdapters.find((a) => a.matches(item)); return adapter ? adapter.convert(item) : item; });
  const known = docs.every((item) => typeof item === "string" || (item && typeof item === "object" && ["text", "content", "pageContent", "page_content"].some((key) => key in item)));
  if (known) recordRetrievedChunks(docs);
  else step.setAttributes({ [sc.MEMTRACE_RETRIEVER_DOCUMENTS]: raw.length });
}

/** Wrap a function with a semantic span, keeping its arguments, return value and errors unchanged. */
export function trace<A extends unknown[], R>(
  fn: (...args: A) => R,
  options: { name?: string; type?: StepType; result?: (value: Awaited<R>) => unknown } = {},
): (...args: A) => R {
  const name = options.name ?? (fn.name || "step"), kind = options.type ?? "chain";
  return (...args: A): R => withStep(name, kind, (step) => {
    try { if (kind !== "guardrail" && capturesContent()) step.setAttributes(stepInputAttributes(kind, name, capture(args))); } catch { /* tracing is best effort */ }
    const finish = (value: Awaited<R>): Awaited<R> => {
      try {
        const semantic = options.result ? options.result(value) : kind === "guardrail" ? {} : value;
        if (kind === "guardrail") recordGuardrail(step, semantic);
        else if (kind === "retriever") recordRetrieval(step, semantic);
        else if (capturesContent()) step.setAttributes(stepOutputAttributes(kind, capture(value)));
      } catch { console.warn(`[MemTrace] Could not record trace result for ${name}`); }
      return value;
    };
    const value = fn(...args);
    return value instanceof Promise ? value.then(finish) as R : finish(value as Awaited<R>) as R;
  });
}
