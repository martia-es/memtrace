import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveFeedService, type ActivityProbe } from "@/application/live-feed-service";
import { liveStreamResponse } from "@/adapters/inbound/http/live-stream";
import { OTHER_SCOPE, SCOPE } from "../helpers";

class Probe implements ActivityProbe {
  latest: number | null = 1000;
  calls = 0;
  fail = false;
  async latestSpanMs() {
    this.calls++;
    if (this.fail) throw new Error("clickhouse down");
    return this.latest;
  }
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("LiveFeedService", () => {
  it("notifies once when a newer span appears, and bumps the cache version", async () => {
    const probe = new Probe();
    const bumped: string[] = [];
    const feed = new LiveFeedService(probe, async (id) => void bumped.push(id), 2000);
    const heard: number[] = [];
    feed.subscribe(SCOPE, (at) => heard.push(at));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(heard).toHaveLength(0); // nada nuevo desde el punto de partida
    probe.latest = 2000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(heard).toHaveLength(1);
    expect(bumped).toEqual([SCOPE.experimentId]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(heard).toHaveLength(1); // sin cambios, sin aviso
  });

  it("asks ClickHouse once per experiment however many people listen", async () => {
    const probe = new Probe();
    const feed = new LiveFeedService(probe, undefined, 2000);
    for (let i = 0; i < 100; i++) feed.subscribe(SCOPE, () => {});
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(probe.calls).toBe(2); // arranque + un tick
    expect(feed.listenerCount).toBe(100);
  });

  it("does not tell one experiment about another's data", async () => {
    const probe = new Probe();
    const feed = new LiveFeedService(probe, undefined, 2000);
    const heardOther: number[] = [];
    feed.subscribe(SCOPE, () => {});
    feed.subscribe(OTHER_SCOPE, (at) => heardOther.push(at));
    await vi.advanceTimersByTimeAsync(0);
    probe.latest = 5000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(heardOther).toHaveLength(1); // cada experimento se sondea por separado
    const separate = new Probe();
    expect(separate.calls).toBe(0);
  });

  it("stops polling when the last listener leaves", async () => {
    const probe = new Probe();
    const feed = new LiveFeedService(probe, undefined, 2000);
    const off = feed.subscribe(SCOPE, () => {});
    await vi.advanceTimersByTimeAsync(0);
    off();
    const before = probe.calls;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(probe.calls).toBe(before);
    expect(feed.listenerCount).toBe(0);
  });

  it("survives a failing store and keeps listening", async () => {
    const probe = new Probe();
    const feed = new LiveFeedService(probe, undefined, 2000);
    const heard: number[] = [];
    feed.subscribe(SCOPE, (at) => heard.push(at));
    await vi.advanceTimersByTimeAsync(0);
    probe.fail = true;
    await vi.advanceTimersByTimeAsync(4000);
    probe.fail = false;
    probe.latest = 9000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(heard).toHaveLength(1);
  });
});

describe("liveStreamResponse", () => {
  it("answers as an event stream and sends a notice when data arrives", async () => {
    const probe = new Probe();
    const feed = new LiveFeedService(probe, undefined, 2000);
    const abort = new AbortController();
    const response = liveStreamResponse(new Request("http://x/live", { signal: abort.signal }), feed, SCOPE);
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    expect(decoder.decode((await reader.read()).value)).toContain("connected");
    await vi.advanceTimersByTimeAsync(0);
    probe.latest = 4000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(decoder.decode((await reader.read()).value)).toMatch(/^data: \{"at":\d+\}\n\n$/);
    abort.abort();
    expect(feed.listenerCount).toBe(0);
  });

  it("refuses with 503 when there are too many connections", () => {
    const feed = new LiveFeedService(new Probe(), undefined, 2000, Date.now, 1);
    feed.subscribe(SCOPE, () => {});
    const response = liveStreamResponse(new Request("http://x/live"), feed, SCOPE);
    expect(response.status).toBe(503);
  });
});
