import { mount } from "@vue/test-utils";
import { Quasar } from "quasar";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConversationTree from "@/ui/components/ConversationTree.vue";
import SpanTree from "@/ui/components/SpanTree.vue";
import { node, traceDetail } from "../../fakes";

const global = { plugins: [Quasar] };
const llm = node({
  spanId: "llm",
  name: "llm_razonar",
  kind: "llm",
  offsetMs: 100,
  durationMs: 400,
  costUsd: 0.00181,
  genAi: { operation: "chat", provider: null, requestModel: "claude-sonnet", responseModel: null, inputTokens: 520, outputTokens: 149, totalTokens: null, finishReasons: [], temperature: null, maxTokens: null, toolName: null, toolCallId: null },
});
const root = node({ spanId: "root", name: "atender", kind: "agent", durationMs: 1000, children: [llm] });

describe("SpanTree as a waterfall", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("draws one single-line row per span, with its bar placed on the axis of the turn", () => {
    const w = mount(SpanTree, { props: { roots: [root], totalMs: 1000, selectedId: null }, global });
    const rows = w.findAll("[role=treeitem]");
    expect(rows).toHaveLength(2);
    expect(rows[1]!.find(".bar").attributes("style")).toContain("left: 10%");
    expect(rows[1]!.find(".bar").attributes("style")).toContain("width: 40%");
    expect(rows[1]!.text()).toContain("llm_razonar");
  });

  it("puts the label of a narrow bar on the side with more room, never wider than it", () => {
    const early = node({ spanId: "early", name: "early", offsetMs: 10, durationMs: 20 });
    const late = node({ spanId: "late", name: "request_transition", offsetMs: 920, durationMs: 20 });
    const w = mount(SpanTree, { props: { roots: [node({ spanId: "r", kind: "agent", durationMs: 1000, children: [early, late] })], totalMs: 1000, selectedId: null }, global });
    const [, earlyRow, lateRow] = w.findAll("[role=treeitem]");
    const earlyStyle = earlyRow!.find(".label").attributes("style")!;
    const lateStyle = lateRow!.find(".label").attributes("style")!;
    expect(earlyStyle).toContain("left: calc(3%");
    expect(earlyStyle).not.toContain("right:");
    expect(lateStyle).toContain("right: calc(8% + 6px)");
    expect(lateStyle).toContain("max-width: calc(92% - 6px)");
    expect(lateStyle).not.toContain("left:");
  });

  it("shows the breakdown card when the pointer rests on a span and hides it when it leaves", async () => {
    const w = mount(SpanTree, { props: { roots: [root], totalMs: 1000, selectedId: null }, global, attachTo: document.body });
    const row = w.findAll("[role=treeitem]")[1]!;
    await row.trigger("mouseenter");
    vi.advanceTimersByTime(300);
    await w.vm.$nextTick();
    const card = document.body.querySelector("[data-testid=span-hover]");
    expect(card?.textContent).toContain("claude-sonnet");
    expect(card?.textContent).toContain("40% of the turn");
    expect(card?.textContent).toContain("$0.00181");
    await row.trigger("mouseleave");
    await w.vm.$nextTick();
    expect(document.body.querySelector("[data-testid=span-hover]")).toBeNull();
    w.unmount();
  });
});

describe("ConversationTree shows one turn under a strip of bars", () => {
  const turns = ["a", "b", "c"].map((c) => traceDetail({ traceId: c.repeat(32), durationMs: 1000, roots: [node({ spanId: `r-${c}`, children: [] })] }));
  const mountTree = (selectedTraceId: string | null, list = turns) => mount(ConversationTree, { props: { turns: list, selectedTraceId, selectedSpanId: null }, global });

  it("draws one bar per turn and opens only the selected one", () => {
    const w = mountTree(turns[1]!.traceId);
    expect(w.findAll(".bar-cell")).toHaveLength(3);
    expect(w.findAll("[data-testid=turn-open]")).toHaveLength(1);
    expect(w.find(".strip-title").text()).toBe("Turn 2 of 3");
    expect(w.findAll(".bar-cell")[1]!.attributes("aria-pressed")).toBe("true");
  });

  it("a bar and the arrows ask for another turn's root span", async () => {
    const w = mountTree(turns[1]!.traceId);
    await w.findAll(".bar-cell")[2]!.trigger("click");
    expect(w.emitted("select")![0]).toEqual([turns[2]!.traceId, "r-c"]);
    await w.find(".strip").trigger("keydown", { key: "ArrowLeft" });
    expect(w.emitted("select")![1]).toEqual([turns[0]!.traceId, "r-a"]);
  });

  it("colours the bar of a failed turn and of a turn above the P90", () => {
    const list = Array.from({ length: 10 }, (_, i) =>
      traceDetail({ traceId: String(i).repeat(32), durationMs: i === 9 ? 5000 : 500, status: i === 3 ? "error" : "ok", roots: [node({ spanId: `r${i}`, children: [] })] }),
    );
    const w = mountTree(list[0]!.traceId, list);
    const states = w.findAll(".bar-cell").map((b) => b.attributes("data-state"));
    expect(states[3]).toBe("error");
    expect(states[9]).toBe("slow");
    expect(states.filter((s) => s === "ok")).toHaveLength(8);
  });

  it("hides the strip with a single turn", () => {
    const w = mountTree(turns[0]!.traceId, [turns[0]!]);
    expect(w.find(".strip-card").exists()).toBe(false);
    expect(w.findAll("[data-testid=turn-open]")).toHaveLength(1);
  });
});
