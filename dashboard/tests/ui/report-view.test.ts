import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import MetricReportView from "@/ui/components/MetricReportView.vue";
import CustomChartsPanel from "@/ui/components/CustomChartsPanel.vue";
import type { MetricReportDto } from "@/application/identity-api";
import type { ReportLayout } from "@/domain/report-layout";
import { Quasar } from "quasar";
import { IDENTITY_API, TRACE_API } from "@/dependency-container";
import { FakeIdentityApi, FakeTraceApi } from "../fakes";
import { numberTemplatesFor } from "@/domain/custom-chart-vocabulary";

const two: ReportLayout = {
  tabs: [
    { id: "a", title: "Overview", sections: [{ id: "s1", title: "Volume", blocks: [{ id: "b1", type: "text", markdown: "**Notes** here", x: 0, y: 0, w: 12, h: 2 }] }] },
    { id: "b", title: "Models", sections: [{ id: "s2", title: null, blocks: [] }] },
  ],
};

async function open(layout: ReportLayout) {
  const identity = new FakeIdentityApi();
  let saved: ReportLayout | null = null;
  const report = (l: ReportLayout): MetricReportDto => ({ id: "r", name: "Tool usage", createdAt: "2026-12-14T00:00:00Z", updatedAt: "2026-12-14T00:00:00Z", layout: l, charts: [] });
  identity.getMetricReport = async () => report(layout);
  identity.setMetricReportLayout = async (_e: string, _r: string, l: ReportLayout) => ((saved = l), report(l));
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/", component: { template: "<div/>" } }] });
  await router.push("/");
  const wrapper = mount(MetricReportView, {
    props: { experimentId: "e", reportId: "r", range: {} as never },
    global: { plugins: [Quasar, router], provide: { [IDENTITY_API as symbol]: identity, [TRACE_API as symbol]: new FakeTraceApi() } },
  });
  await flushPromises();
  return { wrapper, saved: () => saved };
}

describe("report view", () => {
  it("shows tabs, section titles and markdown", async () => {
    const { wrapper } = await open(two);
    expect(wrapper.find("[data-testid='tab-a']").text()).toBe("Overview");
    expect(wrapper.find("strong").text()).toBe("Notes");
    expect(wrapper.find("h2").text()).toBe("Volume");
    expect(wrapper.find("[aria-expanded]").exists()).toBe(false);
    await wrapper.find("[data-testid='tab-b']").trigger("click");
    await flushPromises();
    expect(wrapper.text()).not.toContain("Volume");
  });

  it("renames a tab in place of the tab itself", async () => {
    const { wrapper, saved } = await open(two);
    await wrapper.findAll("button").find((b) => b.text() === "Edit layout")!.trigger("click");
    await flushPromises();
    await wrapper.find("[data-testid='tab-a']").trigger("dblclick");
    await flushPromises();
    expect(wrapper.find("[data-testid='tab-a']").exists()).toBe(false);
    const input = wrapper.find("[data-testid='tab-name']");
    expect((input.element as HTMLInputElement).value).toBe("Overview");
    await input.setValue("Costs");
    await input.trigger("keydown.enter");
    await wrapper.findAll("button").find((b) => b.text() === "Save layout")!.trigger("click");
    await flushPromises();
    expect(saved()!.tabs[0]!.title).toBe("Costs");
  });

  it("adds a section in edit mode and saves the whole layout", async () => {
    const { wrapper, saved } = await open(two);
    await wrapper.findAll("button").find((b) => b.text() === "Edit layout")!.trigger("click");
    await flushPromises();
    await wrapper.find("[data-testid='add-section']").trigger("click");
    await wrapper.findAll("button").find((b) => b.text() === "Save layout")!.trigger("click");
    await flushPromises();
    expect(saved()!.tabs[0]!.sections.map((s) => s.title)).toEqual(["Volume", "New section"]);
  });

  it("creates a number chart inside the report and adds it as a KPI", async () => {
    const { wrapper, saved } = await open(two);
    await wrapper.findAll("button").find((b) => b.text() === "Edit layout")!.trigger("click");
    await flushPromises();
    await wrapper.find("[data-testid='add-block']").trigger("click");
    await flushPromises();
    document.body.querySelector<HTMLElement>("[data-testid='add-kpi']")!.click();
    await flushPromises();
    const builder = wrapper.findComponent(CustomChartsPanel);
    expect(builder.props()).toMatchObject({ embedded: true, numberOnly: true });
    expect(document.body.querySelector("aside[role='dialog']")).not.toBeNull();
    const resizer = document.body.querySelector<HTMLElement>("[data-testid='drawer-resizer']")!;
    const before = Number(resizer.getAttribute("aria-valuenow"));
    resizer.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    await flushPromises();
    expect(Number(resizer.getAttribute("aria-valuenow"))).toBe(before - 40);
    builder.vm.$emit("created", { id: "m1", name: "Calls", definition: { chartType: "number", stepTypes: ["llm"], metric: "count", metricAttribute: null, groupByAttribute: null, filters: [] } });
    await wrapper.findAll("button").find((b) => b.text() === "Save layout")!.trigger("click");
    await flushPromises();
    expect(saved()!.tabs[0]!.sections[0]!.blocks.at(-1)).toMatchObject({ type: "kpi", customMetricId: "m1" });
  });
});

describe("number questions", () => {
  it("offers only single-figure questions, for every step, without repeats", () => {
    const found = numberTemplatesFor(["tool", "llm"]);
    expect(found.every((q) => q.definition.chartType === "number" && !q.definition.groupByAttribute)).toBe(true);
    expect(found.map((q) => `${q.definition.stepTypes[0]}|${q.definition.metric}`).sort()).toEqual(["llm|avg_duration", "llm|count", "llm|error_rate", "tool|count", "tool|error_rate"]);
  });
});
