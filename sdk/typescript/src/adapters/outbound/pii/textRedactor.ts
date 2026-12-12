import type { PiiRedactor } from "../../../ports/outbound/redaction.js";

const MAX_DEPTH = 64;

/**
 * A `PiiRedactor` from a `string -> string` function (sync or async). `transform` is applied to every string value found in the
 * content of a span (messages, tool arguments...); the structure is preserved and object keys are left untouched.
 */
export class TextRedactor implements PiiRedactor {
  constructor(private readonly transform: (text: string) => string | Promise<string>) {}

  redact(value: unknown): Promise<unknown> {
    return this.walk(value, 0);
  }

  private async walk(value: unknown, depth: number): Promise<unknown> {
    if (typeof value === "string") return this.transform(value);
    if (depth >= MAX_DEPTH) return value;
    if (Array.isArray(value)) return Promise.all(value.map((v) => this.walk(v, depth + 1)));
    if (value !== null && typeof value === "object") {
      const entries = await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await this.walk(v, depth + 1)] as const));
      return Object.fromEntries(entries);
    }
    return value;
  }
}
