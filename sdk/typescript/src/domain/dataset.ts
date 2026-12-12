import type { EvalItem } from "./evaluation.js";

/** Plain `{input, expectedOutput?, metadata?}` rows (also `expected_output`, as in dataset files written for the Python SDK). */
export function toItem(row: Record<string, any>): EvalItem {
  if (!("input" in row)) throw new Error("A dataset row needs an `input`");
  return { input: row.input, expectedOutput: row.expectedOutput ?? row.expected_output ?? undefined, metadata: row.metadata ?? undefined };
}
