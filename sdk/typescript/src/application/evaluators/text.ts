/** Built-in evaluators that need no judge: JSON, JSON Schema, regular expression and numbers. */
import { evaluator } from "./basic.js";
import type { Score } from "../../domain/evaluation.js";
import type { Evaluator } from "../../ports/outbound/evaluation.js";

// The same notation in both SDKs: `Number()` alone would also accept "0x10" or "".
const NUMBER = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/;
// Absorbs binary rounding, so that 1.01 is within 0.01 of 1.0.
const ROUNDING = 1e-9;

/** `value` as text: strings as they are, anything else as compact JSON. */
export const asText = (value: unknown): string =>
  typeof value === "string" ? value : value === undefined || value === null ? "" : JSON.stringify(value);

const boolean = (name: string, value: boolean, comment?: string): Score => ({ name, value, dataType: "boolean", comment });

/** The JSON value of `output`; throws when it has none. */
function asJson(output: unknown): unknown {
  if (typeof output === "object" && output !== null) return output;
  if (typeof output !== "string") throw new Error("output is not JSON text, an object or an array");
  return JSON.parse(output);
}

/** `is_json`: the output is valid JSON as a whole (an object or array returned by the task counts). */
export const isJson = evaluator("is_json", ({ output }) => {
  try {
    asJson(output);
  } catch (error) {
    return boolean("is_json", false, (error as Error).message);
  }
  return boolean("is_json", true);
});

type Validate = ((value: unknown) => boolean) & { errors?: Array<{ instancePath: string; message?: string }> | null };

async function compile(schema: Record<string, unknown>): Promise<Validate> {
  const draft7 = String(schema.$schema ?? "").includes("draft-07");
  let module: unknown;
  try {
    module = await (draft7 ? import("ajv") : import("ajv/dist/2020.js"));
  } catch {
    throw new Error("jsonSchema requires: npm install ajv");
  }
  const { default: exported } = module as { default: unknown };
  const Ajv = ((exported as { default?: unknown }).default ?? exported) as new (options: object) => { compile(s: object): Validate };
  return new Ajv({ strict: false, logger: false }).compile(schema);
}

/** `json_schema`: the output is JSON that satisfies `schema`. Needs the `ajv` package. */
export function jsonSchema(schema: Record<string, unknown>): Evaluator {
  let validate: Promise<Validate> | undefined;
  return evaluator("json_schema", (async ({ output }: { output: unknown }) => {
    const check = await (validate ??= compile(schema));
    let value: unknown;
    try {
      value = asJson(output);
    } catch (error) {
      return boolean("json_schema", false, (error as Error).message);
    }
    if (check(value)) return boolean("json_schema", true);
    const first = check.errors?.[0];
    return boolean("json_schema", false, `${first?.instancePath ?? ""} ${first?.message ?? ""}`.trim());
  }));
}

/** `regex_match`: `pattern` is found anywhere in the output (anchor it with `^...$` to match it whole). */
export function regexMatch(pattern: string | RegExp): Evaluator {
  const regex = typeof pattern === "string" ? new RegExp(pattern) : new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ""));
  return evaluator("regex_match", ({ output }) => boolean("regex_match", regex.test(asText(output))));
}

const toNumber = (value: unknown): number | undefined => {
  if (typeof value !== "number" && !(typeof value === "string" && NUMBER.test(value))) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

/** `numeric_close`: output and expected output are numbers at most `tolerance` apart. */
export function numericClose({ tolerance = 0 }: { tolerance?: number } = {}): Evaluator {
  if (tolerance < 0) throw new RangeError("tolerance must be >= 0");
  return evaluator("numeric_close", ({ output, expectedOutput }) => {
    if (expectedOutput === undefined || expectedOutput === null) return boolean("numeric_close", false, "no expected_output to compare");
    const actual = toNumber(output);
    const expected = toNumber(expectedOutput);
    if (actual === undefined || expected === undefined) return boolean("numeric_close", false, "output and expected_output must both be numbers");
    return boolean("numeric_close", Math.abs(actual - expected) <= tolerance + ROUNDING);
  });
}
