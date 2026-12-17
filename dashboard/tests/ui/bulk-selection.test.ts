import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { ASSISTANT_API, CURRENT_EXPERIMENT, IDENTITY_API, PROMPT_API, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto } from "@/application/identity-api";
import ConversationsPage from "@/ui/pages/ConversationsPage.vue";
import { permissionsOf } from "../permissions";
import { FakeAssistantApi, FakeIdentityApi, FakeTraceApi, conversation, datasetDto, queueSummary, summary, traceDetail } from "../fakes";
import { chooseOption } from "./select";
import { FakePromptApi, promptSummary } from "../fakes-prompts";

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

describe("bulk selection in the conversation list", () => {
  it("shows the bar with the count, selects the page, and clears", async () => {
    const trace = new FakeTraceApi();
    trace.conversationPages = [{ items: [conversation({ conversationId: "c1" }), conversation({ conversationId: "c2" })], nextCursor: null }];
    const { wrapper } = await mountAt(ConversationsPage, "/e/exp-1/conversations?range=24h", {}, { trace });
    expect(wrapper.find("[data-testid='bulk-bar']").exists()).toBe(false);

    await wrapper.findAll("[data-testid='row-check']")[0]!.setValue(true);
    expect(wrapper.get("[data-testid='bulk-count']").text()).toContain("1");
    expect(wrapper.find("[data-testid='conversations-table'] tr.selected").exists()).toBe(false); // marcar no abre el panel

    await wrapper.get("[data-testid='check-all']").setValue(true);
    expect(wrapper.get("[data-testid='bulk-count']").text()).toContain("2");

    await wrapper.get("[data-testid='bulk-clear']").trigger("click");
    expect(wrapper.find("[data-testid='bulk-bar']").exists()).toBe(false);
  });

  it("lets the person pick which traces of the conversation go to a queue", async () => {
    const trace = new FakeTraceApi();
    trace.conversationPages = [{ items: [conversation({ conversationId: "c1" })], nextCursor: null }];
    trace.conversationTree = { items: [traceDetail({ traceId: "t1" }), traceDetail({ traceId: "t2" }), traceDetail({ traceId: "t3" })], nextCursor: null };
    trace.queues = [queueSummary()];
    const { wrapper } = await mountAt(ConversationsPage, "/e/exp-1/conversations?range=24h", {}, { trace });
    await wrapper.get("[data-testid='row-check']").setValue(true);
    await wrapper.get("[data-testid='bulk-queue']").trigger("click");
    await flushPromises();

    expect($("picked-count")!.textContent).toContain("3");
    await click($("pick-t2"));
    expect($("picked-count")!.textContent).toContain("2");

    await click(document.body.querySelector('input[name="queue"]'));
    await click(document.body.querySelector("form button[type=submit]"));
    expect(trace.addedToQueue).toEqual([{ queueId: "q-1", body: { traceIds: ["t1", "t3"] } }]);
  });

  it("sends the chosen traces to a dataset in one call, with the observed output on request", async () => {
    const trace = new FakeTraceApi();
    trace.conversationPages = [{ items: [conversation({ conversationId: "c1" })], nextCursor: null }];
    trace.conversationTree = { items: [traceDetail({ traceId: "t1" }), traceDetail({ traceId: "t2" })], nextCursor: null };
    trace.datasets = { items: [datasetDto()] };
    const { wrapper } = await mountAt(ConversationsPage, "/e/exp-1/conversations?range=24h", {}, { trace });
    await wrapper.get("[data-testid='row-check']").setValue(true);
    await wrapper.get("[data-testid='bulk-dataset']").trigger("click");
    await flushPromises();

    await chooseOption(document.body, '[data-testid="dataset-select"]', "toy-agent-smoke-test");
    await click($("use-observed"));
    await click(document.body.querySelector("form button[type=submit]"));
    expect(trace.promoteCalls).toHaveLength(1);
    expect(trace.promoteCalls[0]!.body.items).toEqual([
      { traceId: "t1", useObservedOutput: true },
      { traceId: "t2", useObservedOutput: true },
    ]);
  });
});

describe("bulk selection in the flat trace list", () => {
  it("sends the checked traces to a queue", async () => {
    const trace = new FakeTraceApi();
    trace.pages = [{ items: [summary({ traceId: "t1" }), summary({ traceId: "t2" })], nextCursor: null }];
    trace.queues = [queueSummary()];
    const { wrapper } = await mountAt(ConversationsPage, "/e/exp-1/conversations?range=24h&group=flat", {}, { trace });
    await wrapper.findAll("[data-testid='row-check']")[1]!.setValue(true);
    await wrapper.get("[data-testid='bulk-queue']").trigger("click");
    await flushPromises();
    expect($("bulk-summary")!.textContent).toContain("1");
    await click(document.body.querySelector('input[name="queue"]'));
    await click(document.body.querySelector("form button[type=submit]"));
    expect(trace.addedToQueue).toEqual([{ queueId: "q-1", body: { traceIds: ["t2"] } }]);
  });
});
