/** The `security/` scenarios of sdk/conformance/ (ADR-095, ADR-103): verdicts and spans that must match the Python SDK. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { flush, initTracer, security, shutdown } from "../src/index.js";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "conformance", "security");
const load = (name: string) => JSON.parse(readFileSync(join(DIR, `${name}.json`), "utf8"));

function detect(call: { detector: string; text: string; systemPrompt?: string; canary?: string }): security.Verdict {
  if (call.detector === "secret_leak") return security.secretLeak(call.text);
  if (call.detector === "pii_leak") return security.piiLeak(call.text);
  return security.systemPromptLeak(call.text, call.systemPrompt ?? "", { canary: call.canary });
}

function rule(name: string, spec: any): security.Rule {
  const options = spec.severity ? { severity: spec.severity } : {};
  if (spec.under !== undefined) return security.under(spec.under, options);
  if (spec.domainIn !== undefined) return security.domainIn(spec.domainIn, options);
  if (spec.oneOf !== undefined) return security.oneOf(spec.oneOf, options);
  throw new Error(`unknown rule for ${name}`);
}

let exporter: InMemorySpanExporter;
beforeEach(() => { exporter = new InMemorySpanExporter(); initTracer({ serviceName: "conf-agent", spanExporter: exporter }); });
afterEach(async () => { await shutdown(); });

describe("security scenarios", () => {
  it("detectors", () => {
    for (const c of load("detectors").cases) {
      const v = detect(c);
      expect({ detected: v.detected, ...pick(v, c.expect) }, `${c.detector}: ${c.text}`).toEqual(c.expect);
    }
  });

  it("tool policy", () => {
    for (const s of load("policy").scenarios) {
      const rules: Record<string, Record<string, security.Rule>> = {};
      for (const [tool, args] of Object.entries<any>(s.policy.rules ?? {})) {
        rules[tool] = Object.fromEntries(Object.entries<any>(args).map(([arg, spec]) => [arg, rule(arg, spec)]));
      }
      const policy = new security.ToolPolicy({ allowedTools: s.policy.allowedTools, rules, mode: s.policy.mode });
      for (const c of s.calls) {
        const v = policy.evaluate(c.tool, c.args);
        expect({ detected: v.detected, ...pick(v, c.expect) }, `${s.name}: ${c.tool} ${JSON.stringify(c.args)}`).toEqual(c.expect);
      }
    }
  });

  it("spans", async () => {
    for (const c of load("span").cases) {
      exporter.reset();
      detect(c.call);
      await flush();
      const spans = exporter.getFinishedSpans().filter((s) => s.name.startsWith("security."));
      expect(spans.map((s) => s.name)).toEqual(c.expect.spans.map((s: any) => s.name));
      c.expect.spans.forEach((want: any, i: number) => {
        const attributes = spans[i]!.attributes;
        for (const [key, value] of Object.entries(want.attributes ?? {})) expect(attributes[key], key).toBe(value);
        for (const key of want.absent ?? []) expect(attributes, key).not.toHaveProperty(key);
        for (const text of want.neverContains ?? []) expect(JSON.stringify(attributes)).not.toContain(text);
      });
    }
  });
});

/** The verdict's fields named in `expect` (detected is always compared). */
function pick(verdict: security.Verdict, expected: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(expected)) if (key !== "detected") out[key] = (verdict as any)[key];
  return out;
}
