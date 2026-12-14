import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import ReportCard from "@/ui/components/ReportCard.vue";
import MetricReportView from "@/ui/components/MetricReportView.vue";
import type { MetricReportDto } from "@/application/identity-api";
import type { ReportLayout } from "@/domain/report-layout";
import { Quasar } from "quasar";
import { IDENTITY_API, TRACE_API } from "@/dependency-container";
import { FakeIdentityApi, FakeTraceApi } from "../fakes";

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
  return { wrapper, identity, saved: () => saved };
}

describe("report view", () => {
  it("deletes the report from edit mode after confirming", async () => {
    const { wrapper, identity } = await open(two);
    let deleted = "";
    identity.deleteMetricReport = async (...args: unknown[]) => void (deleted = args[1] as string);
    await wrapper.findAll("button").find((b) => b.text() === "Edit layout")!.trigger("click");
    await flushPromises();
    await wrapper.findAll("button").find((b) => b.text() === "Delete")!.trigger("click");
    await flushPromises();
    document.querySelector<HTMLElement>("[data-testid='confirm-delete']")!.click();
    await flushPromises();
    expect(deleted).toBe("r");
    expect(wrapper.emitted("deleted")).toHaveLength(1);
  });

  it("shows tabs, a collapsible section and markdown", async () => {
    const { wrapper } = await open(two);
    expect(wrapper.find("[data-testid='tab-a']").text()).toBe("Overview");
    expect(wrapper.find("strong").text()).toBe("Notes");
    await wrapper.find("[aria-expanded='true']").trigger("click");
    expect(wrapper.text()).not.toContain("Notes here");
    await wrapper.find("[data-testid='tab-b']").trigger("click");
    await flushPromises();
    expect(wrapper.text()).not.toContain("Volume");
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
});

describe("report card", () => {
  it("deletes from the card menu without opening the report, and keeps it on cancel", async () => {
    const identity = new FakeIdentityApi();
    let calls = 0;
    identity.deleteMetricReport = async () => void calls++;
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/", component: { template: "<div/>" } }, { path: "/r/:experimentId/:reportId", name: "overview-report", component: { template: "<div/>" } }] });
    await router.push("/");
    const wrapper = mount(ReportCard, {
      attachTo: document.body,
      props: { experimentId: "e", report: { id: "r", name: "Tool usage", createdAt: "2026-12-14T00:00:00Z", updatedAt: "2026-12-14T00:00:00Z" } },
      global: { plugins: [Quasar, router], provide: { [IDENTITY_API as symbol]: identity } },
    });
    await flushPromises();
    const click = async (testId: string) => {
      document.querySelector<HTMLElement>(`[data-testid='${testId}']`)!.click();
      await flushPromises();
    };
    await click("report-menu");
    await click("report-delete");
    expect(router.currentRoute.value.path).toBe("/");
    [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Cancel")!.click();
    await flushPromises();
    expect(calls).toBe(0);
    await click("report-menu");
    await click("report-delete");
    await click("confirm-delete");
    expect(calls).toBe(1);
    expect(wrapper.emitted("deleted")).toHaveLength(1);
    wrapper.unmount();
  });
});
