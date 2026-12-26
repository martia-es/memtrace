import { describe, expect, it, vi } from "vitest";
import { LessonTestService } from "@/application/lesson-test-service";
import { hashOverrideToken } from "@/application/prompt-service";

const scope = { experimentId: "e1", serviceName: "s" };
const failed = { traceId: "a".repeat(32), question: "Change my flight", answer: "Done" };

function setup({ isProduction = false, asksForRule = true, status = "proposed" } = {}) {
  const created: { tokenHash: string; version: number }[] = [];
  let uses = 0;
  const chat = vi.fn(async (_e: string, _d: string, input: { headers: Record<string, string> }) => {
    if (asksForRule) uses += 1;
    void input;
    return { reply: "Shall I confirm?", sessionId: null, traceId: "b".repeat(32), latencyMs: 1 };
  });
  const service = new LessonTestService(
    { get: async () => ({ summary: { lesson: { status, originMetrics: { findingId: "f1" } }, current: { version: 2 } }, evidence: [] }) } as never,
    { create: async (i) => void created.push(i), consume: async () => null, uses: async () => uses },
    { finding: async () => ({ cause: { step: "", error: "", silent: true }, baseline: { total: 1, failed: 1 } }) },
    { failedCases: async () => [failed], casesByTrace: async () => [] },
    { getCard: async () => ({ deployments: [{ id: "d1", environment: { isProduction } }] }), chat } as never,
    {} as never,
  );
  return { service, created, chat };
}

const run = (service: LessonTestService, traceId = failed.traceId) => service.run(scope, "l1", "u1", { deploymentId: "d1", traceId });

describe("LessonTestService", () => {
  it("repeats the failed question with a token for that version and says the rule was taken", async () => {
    const { service, created, chat } = setup();
    expect(await run(service)).toEqual({ reply: "Shall I confirm?", traceId: "b".repeat(32), applied: true });
    const token = (chat.mock.calls[0]![2] as { headers: Record<string, string> }).headers["x-memtrace-prompt-override"]!;
    expect(created).toMatchObject([{ tokenHash: hashOverrideToken(token), version: 2 }]);
  });

  it("says so when the agent never asked for the rule", async () => {
    expect((await run(setup({ asksForRule: false }).service)).applied).toBe(false);
  });

  it("refuses production, retired rules and conversations that are not its failures", async () => {
    await expect(run(setup({ isProduction: true }).service)).rejects.toThrow(/production/);
    await expect(run(setup({ status: "retired" }).service)).rejects.toThrow(/cannot be tried/);
    await expect(run(setup().service, "c".repeat(32))).rejects.toThrow(/not one of/);
  });
});
