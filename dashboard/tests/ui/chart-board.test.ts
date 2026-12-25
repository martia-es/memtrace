import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { Quasar } from "quasar";
import type { BoardCardDto, CustomMetricDefinitionDto } from "@contract";
import ChartBoard from "@/ui/components/ChartBoard.vue";
import { TRACE_API } from "@/dependency-container";
import { FakeTraceApi } from "../fakes";

const card: BoardCardDto = { id: "c1", traceId: null, conversationId: "c1", name: "", service: "bot", startTime: "2026-12-25T10:00:00Z", durationMs: 2100, status: "error", model: "gpt-5.2", userId: null, totalTokens: 10, costUsd: null, input: "¿Dónde está mi pedido?" };
const definition: CustomMetricDefinitionDto = { chartType: "board", stepTypes: [], metric: "count", metricAttribute: null, groupByAttribute: null, filters: [], board: { source: "conversations", columnBy: "status", fields: ["model"] } };

describe("board of cards", () => {
  it("shows the columns with their totals and cards, and loads more of one column", async () => {
    const api = new FakeTraceApi();
    api.board = { columns: [{ value: "error", total: 2, cards: [card] }] };
    const wrapper = mount(ChartBoard, { props: { definition, experimentId: "e", range: {} as never }, global: { plugins: [Quasar], provide: { [TRACE_API as symbol]: api } } });
    await flushPromises();
    expect(wrapper.text()).toContain("Error");
    expect(wrapper.text()).toContain("¿Dónde está mi pedido?");
    expect(wrapper.text()).toContain("gpt-5.2");

    api.board = { columns: [{ value: "error", total: 2, cards: [{ ...card, id: "c2" }] }] };
    await wrapper.find("[data-testid='board-more']").trigger("click");
    await flushPromises();
    expect(wrapper.findAll("[data-testid='board-card']")).toHaveLength(2);
    expect(wrapper.find("[data-testid='board-more']").exists()).toBe(false);
  });
});
