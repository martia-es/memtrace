import { describe, expect, it } from "vitest";
import { buildPromptEvidence, wilsonMargin, type PromptEvidenceRows, type VersionTraceRow } from "@/domain/prompt-evidence";

const range = { fromMs: 0, toMs: 1000 };
const tokens = (version: number, inputTokens: number, outputTokens: number, costUsd: number | null) => ({ version, model: "m", inputTokens, outputTokens, costUsd, unpricedTokens: costUsd === null ? inputTokens + outputTokens : 0 });

const trace = (version: number, extra: Partial<VersionTraceRow> = {}): VersionTraceRow => ({
  version, traces: 100, conversations: 40, errorTraces: 10, p50Ms: 800, p95Ms: 2400, firstSeenMs: 10, lastSeenMs: 900, ...extra,
});
const rows = (extra: Partial<PromptEvidenceRows> = {}): PromptEvidenceRows => ({ traces: [], days: [], tokens: [], errors: [], feedback: [], evaluators: [], ...extra });
const errorGroup = (version: number, message: string, traces: number) => ({
  version, kind: "tool", name: "get_weather", message, exceptionType: "", exceptionMessage: "", occurrences: traces, traces, conversations: 0, firstSeenMs: 1, lastSeenMs: 2,
});

describe("buildPromptEvidence (ADR-069)", () => {
  it("returns only the versions with traffic, newest first, with the error rate", () => {
    const { versions } = buildPromptEvidence(rows({ traces: [trace(1), trace(3, { errorTraces: 0 }), trace(2, { traces: 50, errorTraces: 5 })] }), range);
    expect(versions.map((v) => v.version)).toEqual([3, 2, 1]);
    expect(versions.map((v) => v.errorRate)).toEqual([0, 0.1, 0.1]);
    expect(buildPromptEvidence(rows(), range).versions).toEqual([]);
  });

  it("adds up the stored cost and gives the cost per trace", () => {
    const [v] = buildPromptEvidence(
      rows({ traces: [trace(1, { traces: 10 })], tokens: [tokens(1, 1_000_000, 100_000, 3)] }),
      range,
    ).versions;
    expect(v!.costUsd).toBeCloseTo(3);
    expect(v!.costPerTraceUsd).toBeCloseTo(0.3);
    expect(v!.costComplete).toBe(true);
    expect([v!.inputTokens, v!.outputTokens]).toEqual([1_000_000, 100_000]);
  });

  it("marks the cost as a minimum when some model has no known price, and as unknown when none has", () => {
    const partial = buildPromptEvidence(
      rows({ traces: [trace(1)], tokens: [tokens(1, 1000, 0, 0.002), tokens(1, 5000, 0, null)] }),
      range,
    ).versions[0]!;
    expect(partial.costUsd).toBeCloseTo(0.002);
    expect(partial.costComplete).toBe(false);

    const unknown = buildPromptEvidence(rows({ traces: [trace(1)], tokens: [tokens(1, 5000, 0, null)] }), range).versions[0]!;
    expect(unknown.costUsd).toBeNull();
    expect(unknown.costPerTraceUsd).toBeNull();
  });

  it("keeps each version's tokens, errors, feedback and evaluators apart", () => {
    const { versions } = buildPromptEvidence(
      rows({
        traces: [trace(1), trace(2)],
        tokens: [tokens(1, 100, 0, 0.0002), tokens(2, 900, 0, 0.0018)],
        feedback: [{ version: 2, up: 9, down: 1, ratedTraces: 10 }],
        evaluators: [{ version: 1, name: "tone", dataType: "boolean", items: 20, average: 0.5 }, { version: 2, name: "tone", dataType: "boolean", items: 20, average: 0.9 }],
      }),
      range,
    );
    const [v2, v1] = versions;
    expect([v1!.inputTokens, v2!.inputTokens]).toEqual([100, 900]);
    expect(v1!.feedback).toEqual({ up: 0, down: 0, ratedTraces: 0, satisfaction: null });
    expect(v2!.feedback).toEqual({ up: 9, down: 1, ratedTraces: 10, satisfaction: 90 });
    expect([v1!.evaluators[0]!.value, v2!.evaluators[0]!.value]).toEqual([0.5, 0.9]);
  });

  it("names the failures in business language, worst first, at most three", () => {
    const [v] = buildPromptEvidence(
      rows({
        traces: [trace(1, { errorTraces: 30 })],
        errors: [
          errorGroup(1, "429 Too Many Requests", 12),
          errorGroup(1, "request timed out after 30s", 9),
          errorGroup(1, "HTTP 503 Service Unavailable", 6),
          errorGroup(1, "status 404 not found", 3),
          errorGroup(2, "401 Unauthorized", 99), // another version: must not leak into this one
        ],
      }),
      range,
    ).versions;
    expect(v!.errorCauses).toHaveLength(3);
    expect(v!.errorCauses.map((c) => c.id)).toEqual(expect.arrayContaining(["quota_exceeded", "timeout"]));
    expect(v!.errorCauses.map((c) => c.id)).not.toContain("access_denied");
    expect(v!.errorCauses[0]).toMatchObject({ title: expect.any(String), severity: expect.stringMatching(/high|medium|low/), traces: expect.any(Number) });
  });

  it("a version without failures has no causes", () => {
    const [v] = buildPromptEvidence(rows({ traces: [trace(1, { errorTraces: 0 })] }), range).versions;
    expect(v!.errorCauses).toEqual([]);
  });

  it("orders evaluators by name and keeps numeric and categorical ones", () => {
    const [v] = buildPromptEvidence(
      rows({
        traces: [trace(1)],
        evaluators: [
          { version: 1, name: "relevance", dataType: "numeric", items: 8, average: 4.2 },
          { version: 1, name: "category", dataType: "categorical", items: 8, average: null },
          { version: 1, name: "accurate", dataType: "boolean", items: 8, average: 0.75 },
        ],
      }),
      range,
    ).versions;
    expect(v!.evaluators.map((e) => [e.name, e.dataType, e.value])).toEqual([["accurate", "boolean", 0.75], ["category", "categorical", null], ["relevance", "numeric", 4.2]]);
  });
});

describe("error margin and daily series", () => {
  const DAY = 86_400_000;

  it("has a margin that is zero without traces, shrinks with the sample and stays above zero with no errors", () => {
    expect(wilsonMargin(0, 0)).toBe(0);
    expect(wilsonMargin(10, 100)).toBeGreaterThan(wilsonMargin(100, 1000));
    expect(wilsonMargin(0, 50)).toBeGreaterThan(0.02);
  });

  it("gives one point per day of the range, with zeros on quiet days", () => {
    const [v] = buildPromptEvidence(rows({ traces: [trace(1)], days: [{ version: 1, dayMs: 2 * DAY, traces: 4, errorTraces: 1 }] }), { fromMs: DAY + 5, toMs: 3 * DAY + 5 }).versions;
    expect(v!.days).toEqual([
      { dayMs: DAY, traces: 0, errorTraces: 0 },
      { dayMs: 2 * DAY, traces: 4, errorTraces: 1 },
      { dayMs: 3 * DAY, traces: 0, errorTraces: 0 },
    ]);
  });
});
