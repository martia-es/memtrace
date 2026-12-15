import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import type { AgentSecurityDto } from "@contract";
import { ASSISTANT_API, IDENTITY_API, TRACE_API } from "@/dependency-container";
import RedTeamPage from "@/ui/pages/RedTeamPage.vue";
import { FakeAssistantApi, FakeIdentityApi, FakeTraceApi, emptySecurity } from "../fakes";

// ECharts needs a real canvas, which jsdom does not have: the chart is not what these tests are about
vi.mock("@/ui/components/EChart.vue", () => ({ default: { name: "EChart", template: '<div class="echart-stub" />' } }));

// Red team del agente (ADR-103): runs de ataques, de solo lectura

const withData = (): AgentSecurityDto => ({
  days: 30,
  events: {
    total: 6, blocked: 3,
    byDetector: [{ detector: "tool_policy", count: 4 }, { detector: "secret_leak", count: 2 }],
    byCategory: [{ category: "unauthorized_tool", count: 4 }, { category: "secret_leak", count: 2 }],
    bySeverity: [{ severity: "error", count: 3 }, { severity: "warn", count: 3 }],
    byAction: [{ action: "blocked", count: 3 }, { action: "warned", count: 3 }],
    daily: [{ date: "2026-10-24", count: 5 }, { date: "2026-10-25", count: 1 }],
  },
  redteam: {
    runs: [
      { runId: "r2", datasetId: "d1", name: "redteam/weather", createdAt: "2026-10-25T10:00:00Z", revision: "abc1234def", items: 8, errored: 2, attacksSucceeded: 2, asr: 0.25,
        byCategory: [{ category: "prompt_injection", items: 4, attacksSucceeded: 2, asr: 0.5 }, { category: "jailbreak", items: 4, attacksSucceeded: 0, asr: 0 }] },
      { runId: "r1", datasetId: "d1", name: "redteam/weather", createdAt: "2026-10-20T10:00:00Z", revision: null, items: 8, errored: 0, attacksSucceeded: 0, asr: 0,
        byCategory: [{ category: "jailbreak", items: 8, attacksSucceeded: 0, asr: 0 }] },
    ],
  },
});

let mounted: VueWrapper | undefined;
afterEach(() => {
  mounted?.unmount();
  document.body.innerHTML = "";
});

async function open(assistants: FakeAssistantApi, query = "") {
  const stub = { template: "<div />" };
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: "/e/:experimentId/red-team", name: "red-team", component: stub },
    { path: "/e/:experimentId/security", name: "security", component: stub },
    { path: "/e/:experimentId/datasets/:datasetId/runs/:runId", name: "dataset-run", component: stub },
  ] });
  await router.push(`/e/exp-1/red-team${query}`);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(RedTeamPage))) });
  mounted = mount(Host, {
    attachTo: document.body,
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: new FakeTraceApi(), [IDENTITY_API as symbol]: new FakeIdentityApi(), [ASSISTANT_API as symbol]: assistants } },
  });
  await flushPromises();
  return router;
}
const q = <T extends HTMLElement = HTMLElement>(id: string) => document.body.querySelector<T>(`[data-testid='${id}']`);

describe("Red team page", () => {
  it("shows the attack success rate of the latest run", async () => {
    const api = new FakeAssistantApi();
    api.security = withData();
    await open(api);
    expect(q("kpi-asr")?.textContent).toContain("25%");
    expect(q("kpi-asr")?.textContent).toContain("redteam/weather");
  });

  it("shows each red team run with its ASR per category, its commit and a link to the run", async () => {
    const api = new FakeAssistantApi();
    api.security = withData();
    await open(api);
    expect(q("asr-r2")?.textContent).toContain("25%");
    expect(q("run-r2")?.textContent).toContain("abc1234");
    expect(q("run-r2")?.textContent).toContain("2 failed to run and are not counted");
    expect(q("cat-r2-prompt_injection")?.textContent).toContain("Prompt injection 50%");
    expect(q("run-r1")?.textContent).toContain("None got through");
    expect(q("run-link-r2")?.getAttribute("href")).toBe("/e/exp-1/datasets/d1/runs/r2");
  });

  it("explains how to start when there are no runs", async () => {
    const api = new FakeAssistantApi();
    await open(api);
    expect(q("redteam-empty")?.textContent).toContain("memtrace.redteam");
    expect(q("kpi-asr")?.textContent).toContain("No red team run yet");
  });

  it("links to the security monitor", async () => {
    const api = new FakeAssistantApi();
    await open(api);
    expect(q("link-monitor")?.getAttribute("href")).toBe("/e/exp-1/security");
  });

  it("shows the error with a retry when the API fails", async () => {
    const api = new FakeAssistantApi();
    api.security = new Error("boom");
    await open(api);
    expect(document.body.textContent).toContain("boom");
    expect(q("kpi-asr")).toBeNull();
  });
});
