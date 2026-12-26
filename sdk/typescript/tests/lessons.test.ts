import { describe, expect, it, vi } from "vitest";
import { HttpLessonClient } from "../src/adapters/outbound/http/lessonClient.js";
import { LessonReader } from "../src/application/lessons/reader.js";

const item = { id: "l1", version: 2, title: "City", guidance: "Ask for the city first.", match: {} };
const ok = () => new Response(JSON.stringify({ items: [item] }), { status: 200 });

function setup(fetch: typeof globalThis.fetch) {
  const clock = { now: 0 };
  const annotate = vi.fn();
  const source = new HttpLessonClient({ baseUrl: "http://api/v1/experiments/e1", apiKey: "k", fetch });
  return { clock, annotate, reader: new LessonReader(source, { environment: "dev", annotate, clock: () => clock.now, warn: () => {} }) };
}

describe("lessons", () => {
  it("reads the rules of the environment, caches them and stamps the trace", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => ok());
    const { reader, annotate } = setup(fetch);
    expect((await reader.get({ tools: ["b", "a"] })).text).toBe("- Ask for the city first.");
    await reader.get({ tools: ["a", "b"] });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]![0])).toContain("/lessons/active?environment=dev&tool=a&tool=b");
    expect(annotate).toHaveBeenCalledWith({ "memtrace.lessons": "l1@2" });
  });

  it("keeps the last known rules, or none, when MemTrace fails", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementationOnce(async () => ok()).mockRejectedValue(new Error("down"));
    const { reader, clock } = setup(fetch);
    await reader.get();
    clock.now = 61;
    expect((await reader.get()).items).toHaveLength(1);
    expect((await reader.get({ tools: ["other"] })).text).toBe("");
  });

  it("asks for a tried rule with the token, never caches it and marks the run", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => ok());
    const annotate = vi.fn();
    const token = `mto_${"a".repeat(40)}`;
    const source = new HttpLessonClient({ baseUrl: "http://api/v1/experiments/e1", apiKey: "k", fetch });
    const reader = new LessonReader(source, { environment: "dev", annotate, override: () => token });
    await reader.get();
    await reader.get();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[0]![0])).toContain(`override=${token}`);
    expect(annotate).toHaveBeenCalledWith({ "memtrace.playground": "true", "memtrace.lessons": "l1@2" });
  });
});
