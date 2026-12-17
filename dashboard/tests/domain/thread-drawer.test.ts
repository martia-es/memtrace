import { describe, expect, it } from "vitest";
import { businessThread, defaultOpenTurn, defaultSelection, drawerMode } from "@/domain/thread-drawer";
import { node, traceDetail } from "../fakes";

const base = { threadCount: 1, canTechnical: true };

describe("drawerMode", () => {
  it("one thread: technical·full by default, and the detail is chosen", () => {
    expect(drawerMode(base)).toMatchObject({ view: "technical", detail: "full", detailLocked: false, multi: false });
    expect(drawerMode({ ...base, detail: "summary" }).detail).toBe("summary");
  });

  it("business defaults to the summary", () => {
    expect(drawerMode({ ...base, view: "business" })).toMatchObject({ view: "business", detail: "summary" });
  });

  it("several threads: whole conversation, the detail is locked on full", () => {
    expect(drawerMode({ ...base, threadCount: 3, view: "business", detail: "summary" })).toMatchObject({ multi: true, detailLocked: true, detail: "full" });
  });

  it("people who cannot read the technical trace only get business", () => {
    expect(drawerMode({ ...base, canTechnical: false, view: "technical" })).toMatchObject({ views: ["business"], view: "business" });
  });

  it("has no Harness view: an old ?view=harness falls back to Technical", () => {
    expect(drawerMode({ ...base, view: "harness" })).toMatchObject({ views: ["technical", "business"], view: "technical" });
  });

  it("ignores invalid values from the URL", () => {
    expect(drawerMode({ ...base, view: "nope", detail: "nope" })).toMatchObject({ view: "technical", detail: "full" });
  });
});

describe("defaultSelection", () => {
  it("prefers the first failing span, then the root of the first turn", () => {
    const failing = node({ spanId: "bad", status: { code: "error", message: "x" } });
    const ok = traceDetail({ traceId: "a".repeat(32), roots: [node({ spanId: "root", children: [failing] })] });
    expect(defaultSelection([ok])).toEqual({ traceId: ok.traceId, spanId: "bad" });
    const clean = traceDetail({ traceId: "b".repeat(32), roots: [node({ spanId: "only" })] });
    expect(defaultSelection([clean])).toEqual({ traceId: clean.traceId, spanId: "only" });
    expect(defaultSelection([])).toBeNull();
  });
});

describe("defaultOpenTurn", () => {
  const turn = (id: string, ...roots: ReturnType<typeof node>[]) => traceDetail({ traceId: id.repeat(32), roots });
  const failing = node({ spanId: "bad", status: { code: "error", message: "x" } });

  it("opens the first turn with an error, else the last one", () => {
    const [a, b, c] = [turn("a", node({ spanId: "ra" })), turn("b", node({ spanId: "rb", children: [failing] })), turn("c", node({ spanId: "rc" }))];
    expect(defaultOpenTurn([a, b, c])?.traceId).toBe(b.traceId);
    expect(defaultOpenTurn([a, c])?.traceId).toBe(c.traceId);
    expect(defaultOpenTurn([])).toBeNull();
  });

  it("selects inside the open turn", () => {
    const [a, c] = [turn("a", node({ spanId: "ra" })), turn("c", node({ spanId: "rc" }))];
    expect(defaultSelection([a, c])).toEqual({ traceId: c.traceId, spanId: "rc" });
  });
});

describe("businessThread", () => {
  it("summary keeps only what was said and drops the steps", () => {
    const roots = [node({ spanId: "r" })];
    const { turns, steps } = businessThread(roots, "summary");
    expect(steps).toEqual([]);
    expect(turns.every((t) => t.kind === "user" || t.kind === "message" || t.kind === "answer")).toBe(true);
  });
});
