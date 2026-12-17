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

describe("ConversationTree opens a single turn", () => {
  const turns = ["a", "b", "c"].map((c) => traceDetail({ traceId: c.repeat(32), durationMs: 1000, roots: [node({ spanId: `r-${c}`, children: [] })] }));
  const mountTree = (selectedTraceId: string | null) => mount(ConversationTree, { props: { turns, selectedTraceId, selectedSpanId: null }, global });

  it("only the selected turn is open; the others keep their header", async () => {
    const w = mountTree(turns[1]!.traceId);
    expect(w.findAll(".run-body")).toHaveLength(1);
    expect(w.findAll(".run")[1]!.find(".run-body").exists()).toBe(true);
    // a header opens its turn without closing the one that is open
    await w.findAll(".run-head")[2]!.trigger("click");
    expect(w.findAll(".run-body")).toHaveLength(2);
  });

  it("selecting a span of another turn opens that turn", async () => {
    const w = mountTree(turns[0]!.traceId);
    await w.setProps({ selectedTraceId: turns[2]!.traceId });
    expect(w.findAll(".run")[2]!.find(".run-body").exists()).toBe(true);
  });
});
