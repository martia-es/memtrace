import { describe, expect, it } from "vitest";
import { stripToolMarkup, businessThread, defaultOpenTurn, defaultSelection, drawerMode } from "@/domain/thread-drawer";
import { node, traceDetail } from "../fakes";

const base = { threadCount: 1, canTechnical: true };

describe("drawerMode", () => {
  it("one thread: technical by default", () => {
    expect(drawerMode(base)).toMatchObject({ view: "technical", multi: false });
  });

  it("several threads: the view is still chosen", () => {
    expect(drawerMode({ ...base, threadCount: 3, view: "business" })).toMatchObject({ view: "business", multi: true });
  });

  it("people who cannot read the technical trace only get business", () => {
    expect(drawerMode({ ...base, canTechnical: false, view: "technical" })).toMatchObject({ views: ["business"], view: "business" });
  });

  it("has no Harness view: an old ?view=harness falls back to Technical", () => {
    expect(drawerMode({ ...base, view: "harness" })).toMatchObject({ views: ["technical", "business"], view: "technical" });
  });

  it("ignores invalid values from the URL", () => {
    expect(drawerMode({ ...base, view: "nope" })).toMatchObject({ view: "technical" });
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
  it("keeps what was said when there are no steps", () => {
    const { turns, steps } = businessThread([node({ spanId: "r" })]);
    expect(steps).toEqual([]);
    expect(turns.every((t) => t.kind !== "action")).toBe(true);
  });
});

describe("stripToolMarkup", () => {
  it("removes tool calls written as text, closed or cut off", () => {
    expect(stripToolMarkup("Hola\n<tool_call>\n<function=x>\n</tool_call>")).toBe("Hola");
    expect(stripToolMarkup("Hola <tool_call> <function=x")).toBe("Hola");
  });
});
