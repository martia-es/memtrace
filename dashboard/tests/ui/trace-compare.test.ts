import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { ASSISTANT_API, CURRENT_EXPERIMENT, IDENTITY_API, PROMPT_API, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto } from "@/application/identity-api";
import ConversationsPage from "@/ui/pages/ConversationsPage.vue";
import { permissionsOf } from "../permissions";
import { FakeAssistantApi, FakeIdentityApi, FakeTraceApi, conversation, node, summary, traceDetail } from "../fakes";
import { FakePromptApi } from "../fakes-prompts";

const experiment: ExperimentDto = { id: "exp-1", organizationId: "org-1", name: "weather", serviceName: "weather-assistant", myRole: "technical", permissions: permissionsOf("technical"), organizationTheme: EMPTY_THEME };

// jsdom no dibuja canvas
vi.mock("@/ui/components/EChart.vue", () => ({ default: { name: "EChart", template: "<div />" } }));

async function mountAt(component: object, path: string, props: Record<string, unknown>, { trace = new FakeTraceApi(), prompts = new FakePromptApi() } = {}) {
  const stub = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/e/:experimentId/conversations", name: "conversations", component: stub },
      { path: "/e/:experimentId/conversations/:conversationId", name: "conversation", component: stub },
      { path: "/e/:experimentId/traces/:traceId", name: "trace", component: stub },
      { path: "/e/:experimentId/prompts", name: "prompts", component: stub },
      { path: "/e/:experimentId/prompts/:promptId", name: "prompt", component: stub },
    ],
  });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component, props))) });
  const wrapper = mount(Host, {
    attachTo: document.body,
    global: {
      plugins: [[Quasar, { plugins: { Dark, Notify } }], router],
      provide: {
        [TRACE_API as symbol]: trace,
        [IDENTITY_API as symbol]: new FakeIdentityApi(),
        [PROMPT_API as symbol]: prompts,
        [ASSISTANT_API as symbol]: new FakeAssistantApi(),
        [CURRENT_EXPERIMENT as symbol]: computed(() => experiment),
      },
    },
  });
  await flushPromises();
  return { wrapper, router, trace, prompts };
}

afterEach(() => {
  document.body.innerHTML = "";
});


const $ = (testId: string) => document.body.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
const click = async (el: Element | null) => {
  (el as HTMLElement).click();
  await flushPromises();
};

const A = "a".repeat(32);
const B = "b".repeat(32);

const byId = async (traceId: string) => {
    const later = traceId === B;
    return traceDetail({
      traceId,
      durationMs: later ? 3800 : 2100,
      totalTokens: later ? 1390 : 812,
      roots: [node({ spanId: `${traceId}-root`, name: "agent", children: later ? [node({ spanId: "extra", name: "get_wind", kind: "tool" })] : [] })],
    });
};

function twoTraces() {
  const trace = new FakeTraceApi();
  vi.spyOn(trace, "getTrace").mockImplementation(byId as never);
  trace.pages = [{ items: [summary({ traceId: B, startTime: "2026-09-02T00:00:00Z" }), summary({ traceId: A, startTime: "2026-09-01T00:00:00Z" })], nextCursor: null }];
  return trace;
}

describe("compare two traces", () => {
  it("opens side by side with the older trace as A, marks the differences and can swap", async () => {
    const { wrapper, router } = await mountAt(ConversationsPage, "/e/exp-1/conversations?range=24h&group=flat", {}, { trace: twoTraces() });
    const checks = wrapper.findAll("[data-testid='row-check']");
    await checks[0]!.setValue(true);
    expect(wrapper.find("[data-testid='bulk-compare']").exists()).toBe(false);
    await checks[1]!.setValue(true);
    await wrapper.get("[data-testid='bulk-compare']").trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.query.compare).toBe(`${A},${B}`);
    expect($("compare-A")!.textContent).not.toContain("+81%");
    expect($("compare-B")!.textContent).toContain("+81%");
    expect($("compare-B")!.textContent).toContain("Only in B");

    await click($("compare-swap"));
    expect(router.currentRoute.value.query.compare).toBe(`${B},${A}`);
    await click($("compare-close"));
    expect($("compare-drawer")).toBeNull();
  });

  it("reopens from a shared link, but not without the technical permission", async () => {
    const path = `/e/exp-1/conversations?range=24h&group=flat&compare=${A},${B}`;
    const first = await mountAt(ConversationsPage, path, {}, { trace: twoTraces() });
    expect($("compare-A")).not.toBeNull();
    first.wrapper.unmount();

    const permissions = experiment.permissions;
    experiment.permissions = permissionsOf("business");
    try {
      await mountAt(ConversationsPage, path, {}, { trace: twoTraces() });
      expect($("compare-drawer")).toBeNull();
    } finally {
      experiment.permissions = permissions;
    }
  });
});
