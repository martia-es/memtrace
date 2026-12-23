import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { afterEach, describe, expect, it } from "vitest";
import { computed, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { EMPTY_THEME, type ExperimentDto } from "@/application/identity-api";
import { ApiError } from "@/application/trace-api";
import { PROMPT_API, CURRENT_EXPERIMENT, IDENTITY_API, TRACE_API } from "@/dependency-container";
import { permissionsOf } from "../permissions";
import { FakePromptApi } from "../fakes-prompts";
import ThreadDrawer from "@/ui/components/ThreadDrawer.vue";
import { router as appRouter } from "@/ui/router";
import { FakeIdentityApi, FakeTraceApi, conversation, node, traceDetail } from "../fakes";

const experiment = (role: "technical" | "business"): ExperimentDto => ({ id: "exp-1", organizationId: "org-1", name: "weather", serviceName: "weather-assistant", myRole: role, permissions: permissionsOf(role), organizationTheme: EMPTY_THEME });

const mounted: VueWrapper[] = [];
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount());
  document.body.innerHTML = "";
});

async function mountDrawer(api: FakeTraceApi, path: string, props: { kind: "conversation" | "trace"; id: string }, role: "technical" | "business" = "technical") {
  const stub = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/e/:experimentId/conversations", name: "conversations", component: stub },
      { path: "/e/:experimentId/traces/:traceId", name: "trace", component: stub },
    ],
  });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(ThreadDrawer, props))) });
  const wrapper = mount(Host, {
    attachTo: document.body,
    global: {
      plugins: [[Quasar, { plugins: { Dark, Notify } }], router],
      provide: { [TRACE_API as symbol]: api, [PROMPT_API as symbol]: new FakePromptApi(), [IDENTITY_API as symbol]: new FakeIdentityApi(), [CURRENT_EXPERIMENT as symbol]: computed(() => experiment(role)) },
    },
  });
  mounted.push(wrapper);
  await flushPromises();
  return { wrapper, router };
}
const body = () => document.body;
const q = (testid: string) => body().querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
const click = async (testid: string) => {
  q(testid)!.click();
  await flushPromises();
};

describe("ThreadDrawer", () => {
  const T1 = "1".repeat(32);
  const T2 = "2".repeat(32);
  const oneThread = (tweak: (api: FakeTraceApi) => void = () => {}) => {
    const api = new FakeTraceApi();
    api.conversationDetail = { ...conversation({ conversationId: "conv-1", turnCount: 1, title: "Do I need an umbrella?" }), turns: { items: [], nextCursor: null } };
    api.conversationTree = { items: [traceDetail({ traceId: T1, roots: [node({ spanId: "s1", name: "get_forecast", children: [node({ spanId: "c1", name: "child-span" })] })] })], nextCursor: null };
    tweak(api);
    return api;
  };
  const manyThreads = (tweak: (api: FakeTraceApi) => void = () => {}) => {
    const api = new FakeTraceApi();
    api.conversationDetail = { ...conversation({ conversationId: "conv-1", turnCount: 2, title: "Hola caracola" }), turns: { items: [], nextCursor: null } };
    api.conversationTree = {
      items: [traceDetail({ traceId: T1, roots: [node({ spanId: "s1", name: "root-1" })] }), traceDetail({ traceId: T2, roots: [node({ spanId: "s2", name: "root-2" })], status: "error", errorCount: 1 })],
      nextCursor: null,
    };
    tweak(api);
    return api;
  };

  it("one thread: opens on Technical·Full with the full span tree and no detail selector", async () => {
    const api = oneThread();
    const { router } = await mountDrawer(api, "/e/exp-1/conversations?open=conv-1", { kind: "conversation", id: "conv-1" });
    expect(api.conversationTreeCalls[0]).toMatchObject({ id: "conv-1" });
    expect(q("thread-technical")).not.toBeNull();
    expect(body().textContent).not.toContain("Do I need an umbrella?"); // the header no longer repeats the user message
    expect(body().textContent).toContain("get_forecast");
    expect(body().textContent).toContain("child-span");
    expect(q("detail-summary")).toBeNull();
  });

  it("one thread: switches to Business, which hides 'Add to dataset'", async () => {
    await mountDrawer(oneThread(), "/e/exp-1/conversations?open=conv-1", { kind: "conversation", id: "conv-1" });
    expect(q("drawer-add-to-dataset")).not.toBeNull();
    await click("view-business");
    expect(q("thread-business")).not.toBeNull();
    expect(q("thread-technical")).toBeNull();
    expect(q("drawer-add-to-dataset")).toBeNull();
    expect(q("drawer-annotate")).not.toBeNull();
  });

  it("several threads: shows the whole conversation and the view is still chosen", async () => {
    await mountDrawer(manyThreads(), "/e/exp-1/conversations?open=conv-1&detail=summary", { kind: "conversation", id: "conv-1" });
    expect(q("detail-summary")).toBeNull();
    expect(q("thread-technical")).not.toBeNull();
    expect(q("thread-1")).toBeNull(); // the chat only lives in the Business view
    await click("view-business");
    expect(q("thread-business")).not.toBeNull();
    expect(q("thread-1")).not.toBeNull();
    expect(q("thread-2")).not.toBeNull();
    expect(q("detail-summary")).toBeNull();
  });

  it("several threads: the Technical view opens on a span, with no chat and no 'Open trace'", async () => {
    await mountDrawer(manyThreads(), "/e/exp-1/conversations?open=conv-1", { kind: "conversation", id: "conv-1" });
    expect(q("back-to-conversation")).toBeNull();
    expect(q("drawer-open-trace")).toBeNull();
    expect(body().textContent).not.toContain("Open trace");
    expect(body().querySelector(".conv-tree .row")).not.toBeNull();
  });

  it("Business fills in the agent's reply from the transcript when the spans do not carry it", async () => {
    const api = oneThread((a) => {
      a.transcript = { conversationId: "conv-1", contentCaptured: true, truncated: false, turns: [{ traceId: T1, startTime: "", model: null, user: "Hola", assistant: "Ya he creado el fichero hola.txt" }] };
    });
    await mountDrawer(api, "/e/exp-1/conversations?open=conv-1&view=business", { kind: "conversation", id: "conv-1" });
    expect(body().textContent).toContain("Ya he creado el fichero hola.txt");
  });

  it("Business shows a readable header and saves the vote on the answer, with an optional reason", async () => {
    const api = oneThread((a) => {
      a.transcript = { conversationId: "conv-1", contentCaptured: true, truncated: false, turns: [{ traceId: T1, startTime: "", model: null, user: "Hola", assistant: "Buenas" }] };
    });
    await mountDrawer(api, "/e/exp-1/conversations?open=conv-1&view=business", { kind: "conversation", id: "conv-1" });
    expect(q("drawer-heading")).not.toBeNull();
    expect(q("drawer-copy-id")).toBeNull();
    expect(q("drawer-add-to-queue")).not.toBeNull();
    await click("vote-no");
    expect(api.sentFeedback).toEqual([{ traceId: T1, rating: -1, comment: null }]);
    expect(q("vote-comment")).not.toBeNull();
    await click("vote-yes");
    expect(api.sentFeedback.at(-1)).toEqual({ traceId: T1, rating: 1, comment: null });
    expect(q("vote-comment")).toBeNull();
  });

  it("people who cannot read the technical trace only get Business, without a view selector", async () => {
    await mountDrawer(oneThread(), "/e/exp-1/conversations?open=conv-1&view=technical", { kind: "conversation", id: "conv-1" }, "business");
    expect(q("thread-business")).not.toBeNull();
    expect(q("view-technical")).toBeNull();
    expect(q("view-business")).toBeNull();
  });

  it("has no Harness view: a harness conversation shows its attributes in Technical, under the selected span", async () => {
    const api = oneThread((a) => {
      a.conversationDetail = { ...conversation({ conversationId: "conv-1", turnCount: 1, harness: "weldon", sandboxCount: 1, permissionsDenied: 2 }), turns: { items: [], nextCursor: null } };
      a.conversationTree = { items: [traceDetail({ traceId: T1, roots: [node({ spanId: "s1", name: "tool bash", attributes: { "weldon.task.id": "T-0007", "container.name": "weldon-x" } })] })], nextCursor: null };
    });
    const { router } = await mountDrawer(api, "/e/exp-1/conversations?open=conv-1&view=harness", { kind: "conversation", id: "conv-1" });
    expect(q("view-harness")).toBeNull();
    expect(q("thread-technical")).not.toBeNull();
    expect(q("span-harness-fields")?.textContent).not.toContain("weldon-x"); // closed by default
    await click("harness-fields-toggle");
    await click("harness-group-toggle-container");
    expect(q("span-harness-fields")?.textContent).toContain("weldon-x");
    expect(body().innerHTML).toContain("Permissions denied: 2"); // the compact summary names it in its tooltip
    expect(router.currentRoute.value.query.view).toBe("harness"); // the URL is left alone; the drawer falls back to Technical
  });

  it("a span without harness attributes shows no harness block", async () => {
    await mountDrawer(oneThread(), "/e/exp-1/conversations?open=conv-1", { kind: "conversation", id: "conv-1" });
    expect(q("span-harness-fields")).toBeNull();
  });

  it("a single trace opens as one thread", async () => {
    const api = new FakeTraceApi();
    api.detail = traceDetail({ traceId: T1, roots: [node({ spanId: "s1", name: "reserva" })] });
    await mountDrawer(api, "/e/exp-1/conversations?range=6h&service=svc-a&group=flat&open=" + T1, { kind: "trace", id: T1 });
    expect(q("thread-technical")).not.toBeNull();
    expect(q("drawer-open-trace")).toBeNull();
  });

  it("emits the trace the actions act on: the last thread of the conversation", async () => {
    const { wrapper } = await mountDrawer(manyThreads(), "/e/exp-1/conversations?open=conv-1", { kind: "conversation", id: "conv-1" });
    await click("drawer-annotate");
    const drawer = wrapper.findComponent(ThreadDrawer);
    expect(drawer.emitted("annotate")?.[0]).toEqual([T2]);
  });

  it("explains an unknown conversation", async () => {
    const api = new FakeTraceApi();
    api.conversationDetail = new ApiError(404, "Not Found", "Conversation x not found");
    api.conversationTree = new ApiError(404, "Not Found", "Conversation x not found");
    await mountDrawer(api, "/e/exp-1/conversations?open=x", { kind: "conversation", id: "x" });
    expect(body().querySelector('[role="alert"]')).not.toBeNull();
  });
});

describe("old conversation links", () => {
  it("open the conversation panel on the list, keeping the filters", () => {
    const route = appRouter.options.routes.find((r) => r.path === "/e/:experimentId")!.children!.find((r) => r.path === "conversations/:conversationId")!;
    const redirect = route.redirect as (to: unknown) => unknown;
    expect(redirect({ params: { experimentId: "e1", conversationId: "conv-9" }, query: { range: "6h", service: "svc-a" } })).toEqual({
      name: "conversations",
      params: { experimentId: "e1" },
      query: { range: "6h", service: "svc-a", group: "conversation", open: "conv-9" },
    });
  });
});

describe("old trace links", () => {
  it("open the trace in the panel of the Traces list, keeping the filters", () => {
    const route = appRouter.options.routes.find((r) => r.path === "/e/:experimentId")!.children!.find((r) => r.path === "traces/:traceId")!;
    const redirect = route.redirect as (to: unknown) => unknown;
    expect(redirect({ params: { experimentId: "e1", traceId: "t".repeat(32) }, query: { range: "365d" } })).toEqual({
      name: "conversations",
      params: { experimentId: "e1" },
      query: { range: "365d", group: "flat", open: "t".repeat(32) },
    });
  });
});
