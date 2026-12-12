import { describe, expect, it, vi } from "vitest";
import { distill, findings, LessonError, save, type Finding } from "../src/adapters/inbound/mem/index.js";

const finding: Finding = { findingId: "f1", cause: "timeout", rule: "search fails", support: 5, failures: 4,
  failureRate: 0.8, lift: 2, decisiveStep: "search", exampleTraceIds: ["trace-1"] };

describe("mem", () => {
  it("distills only the finding and preserves evidence and trigger", async () => {
    const complete = vi.fn().mockResolvedValue('```json\n{"title":"Retry","guidance":"Retry search","situation":"timeout","rationale":"Transient failure"}\n```');
    const lesson = await distill(finding, { complete });
    expect(lesson.match).toEqual({ tools: ["search"] });
    expect(lesson.evidenceTraceIds).toEqual(["trace-1"]);
    expect(complete.mock.calls[0]![0].prompt).not.toContain("trace-1");
  });

  it("rejects unusable lessons before saving", async () => {
    await expect(distill(finding, { complete: async () => '{"title":"x","guidance":""}' })).rejects.toBeInstanceOf(LessonError);
    const lesson = await distill({ ...finding, decisiveStep: "chat" }, { complete: async () => '{"title":"x","guidance":"y"}' });
    await expect(save(lesson, { baseUrl: "https://example.test" })).rejects.toBeInstanceOf(LessonError);
  });

  it("reads findings and sends a proposed lesson to the experiment API", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(new Response(JSON.stringify({ findings: [finding] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ lesson: { id: "l1", status: "proposed" }, current: { version: 1 } }), { status: 201 }));
    const options = { baseUrl: "https://example.test/api/experiments/1", apiKey: "key", fetch };
    expect(await findings({ ...options, since: "2026-01-01" })).toEqual([finding]);
    const lesson = await distill(finding, { complete: async () => '{"title":"x","guidance":"y"}' });
    expect(await save(lesson, options)).toEqual({ lessonId: "l1", status: "proposed", version: 1 });
    expect(String(fetch.mock.calls[0]![0])).toContain("/mem/patterns?from=2026-01-01");
    expect(JSON.parse(String(fetch.mock.calls[1]![1]!.body))).toMatchObject({ findingId: "f1", match: { tools: ["search"] } });
  });
});
