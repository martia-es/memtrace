/** Reads the JSON object an LLM was asked to answer with, tolerating a code fence or surrounding prose. */
export function jsonObject(raw: string): Record<string, unknown> {
  let text = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(text);
  if (fenced) text = fenced[1]!;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    const start = text.indexOf("{"), end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw error;
    value = JSON.parse(text.slice(start, end + 1));
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("The answer is not a JSON object");
  return value as Record<string, unknown>;
}
