import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { defineComponent, h } from "vue";
import { describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { ApiError } from "@/application/trace-api";
import { CURRENT_EXPERIMENT, IDENTITY_API, PROMPT_API, TRACE_API } from "@/dependency-container";
import { FakePromptApi } from "../fakes-prompts";
import ErrorBanner from "@/ui/components/ErrorBanner.vue";
import ConversationsPage from "@/ui/pages/ConversationsPage.vue";
import { permissionsOf } from "../permissions";
import { FakeIdentityApi, FakeTraceApi, conversation, node, summary, traceDetail } from "../fakes";

async function setup(component: object, api: FakeTraceApi, path: string, props: Record<string, unknown> = {}, role = "technical") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/overview", name: "overview", component: { template: "<div />" } },
      { path: "/conversations", name: "conversations", component: { template: "<div />" } },
      { path: "/traces/:traceId", name: "trace", component: { template: "<div />" } },
      { path: "/conversations/:conversationId", name: "conversation", component: { template: "<div />" } },
    ],
  });
  await router.push(path);
  await router.isReady();
  // QPage solo funciona dentro de un layout, igual que en la app
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component, props))) });
  const wrapper = mount(Host, {
    global: { stubs: { teleport: component === ConversationsPage }, plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: api, [IDENTITY_API as symbol]: new FakeIdentityApi(), [PROMPT_API as symbol]: new FakePromptApi(), [CURRENT_EXPERIMENT as symbol]: { value: { myRole: role, permissions: permissionsOf(role) } } } },
  });
  await flushPromises();
  return { wrapper, router };
}

const overview = () => ({
  range: { from: "", to: "", bucketSeconds: 60 },
  totals: { traces: 10, spans: 124318, conversations: 5906, errorTraces: 2, errorRate: 0.021, inputTokens: 1, outputTokens: 1, totalTokens: 5204, costUsd: 0 },
  latencyMs: { p50: 100, p95: 4800, p99: 9000 },
  timeseries: [],
  byModel: [{ model: "sonnet-4-5", calls: 3, inputTokens: 1, outputTokens: 1, p95Ms: 10, costUsd: null }],
  byTool: [],
});

describe("ConversationsPage", () => {
  it("lists conversations by default and offers traces as the second view", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "conv-1", turnCount: 3 })], nextCursor: null }];
    const { wrapper } = await setup(ConversationsPage, api, "/conversations?range=6h&service=svc-a");
    expect(api.listCalls).toHaveLength(0);
    expect(api.conversationCalls[0]).toMatchObject({ service: "svc-a" });
    expect(wrapper.text()).toContain("conv-1");
    expect(wrapper.find(".mode-conversations").attributes("aria-pressed")).toBe("true");
    expect(wrapper.find(".mode-traces").attributes("aria-pressed")).toBe("false");
  });

  it("sends the search text from the URL to both list modes", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    await setup(ConversationsPage, api, "/conversations?q=refund");
    expect(api.conversationCalls[0]).toMatchObject({ text: "refund" });
    const flat = new FakeTraceApi();
    flat.overview = overview();
    await setup(ConversationsPage, flat, "/conversations?q=refund&group=flat");
    expect(flat.listCalls[0]).toMatchObject({ text: "refund" });
  });

  it("lists all traces in the traces view, loads the next page and links to the conversation", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.pages = [
      { items: [summary({ traceId: "1".repeat(32), rootSpanName: "primera", errorCount: 2, conversationId: "conv-7" })], nextCursor: "1" },
      { items: [summary({ traceId: "2".repeat(32), rootSpanName: "segunda" })], nextCursor: null },
    ];
    const { wrapper } = await setup(ConversationsPage, api, "/conversations?range=6h&service=svc-a&group=flat");
    expect(api.conversationCalls).toHaveLength(0);
    expect(api.listCalls[0]).toMatchObject({ service: "svc-a" });
    expect(Date.parse(api.listCalls[0]!.to) - Date.parse(api.listCalls[0]!.from)).toBe(6 * 3600_000);
    expect(wrapper.text()).toContain("primera");
    expect(wrapper.text()).toContain("conv-7");
    expect(wrapper.text()).not.toContain("segunda");
    expect(wrapper.text()).toContain("5,906");

    await wrapper.findAll("button").find((b) => b.text().includes("Load more"))!.trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain("segunda");
    expect(api.listCalls.at(-1)?.cursor).toBe("1");
  });

  it("opens a trace in the panel on click and keeps it in the URL", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.pages = [{ items: [summary({ traceId: "c".repeat(32), rootSpanName: "reserva", input: "Reserva mi vuelo", output: "Hecho" })], nextCursor: null }];
    api.detail = traceDetail({ traceId: "c".repeat(32), roots: [node({ spanId: "s1", name: "reserva" })] });
    const { wrapper, router } = await setup(ConversationsPage, api, "/conversations?range=24h&service=svc-a&group=flat");
    expect(wrapper.find('[data-testid="thread-drawer"]').exists()).toBe(false);

    await wrapper.find("tbody tr").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("conversations");
    expect(router.currentRoute.value.query.open).toBe("c".repeat(32));
    expect(wrapper.find('[data-testid="thread-drawer"]').exists()).toBe(true);
    expect(wrapper.find("aside").text()).toContain("reserva");
  });

  it("opens a conversation in the panel on click and reopens it from a link with ?open=", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "abc def", turnCount: 3, errorTurns: 1, title: "Hola" })], nextCursor: null }];
    api.conversationDetail = { ...conversation({ conversationId: "abc def", turnCount: 3, errorTurns: 1, title: "Hola" }), turns: { items: [], nextCursor: null } };
    api.conversationTree = { items: [traceDetail({ traceId: "t".repeat(32), roots: [node({ spanId: "s1", name: "turn" })] })], nextCursor: null };
    const { wrapper, router } = await setup(ConversationsPage, api, "/conversations?range=24h&service=svc-a");
    expect(wrapper.text()).toContain("abc def");
    expect(wrapper.text()).toContain("Error");

    await wrapper.find("tbody tr").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toMatchObject({ range: "24h", service: "svc-a", open: "abc def" });
    expect(wrapper.find('[data-testid="thread-drawer"]').exists()).toBe(true);
    expect(wrapper.find("aside").text()).toContain("abc def"); // the header shows the id, not the user message

    const reopened = await setup(ConversationsPage, api, "/conversations?open=abc%20def");
    expect(reopened.wrapper.find('[data-testid="thread-drawer"]').exists()).toBe(true);
  });

  it("shows one line per conversation with the number of traces it groups as its first column", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "conv-1", turnCount: 3 }), conversation({ conversationId: "conv-2", turnCount: 1 })], nextCursor: null }];
    const { wrapper } = await setup(ConversationsPage, api, "/conversations?range=24h");
    expect(wrapper.findAll('[data-testid="trace-count"]').map((l) => l.text())).toEqual(["⇆ 3", "⇆ 1"]);
    expect(wrapper.findAll('[data-testid="trace-count"]').map((l) => l.attributes("title"))).toEqual(["3 traces", "1 trace"]);
    expect(wrapper.findAll("thead th").map((h) => h.text())).toEqual(["", "Turns", "First input", "Last output", "Conversation", "Last error", "Last activity", "Latency", "Tokens", "Cost", "Status", "Prompt", "Harness", "Note", "Feedback"]);
    expect(wrapper.findAll("tbody tr")).toHaveLength(2); // no stacked sheets under the rows
  });

  it("shows the real answer as the last output, and the story as the last error when the conversation went wrong", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "conv-ok", lastOutput: "Todo bien." }), conversation({ conversationId: "conv-bad", errorTurns: 1 })], nextCursor: null }];
    const { wrapper } = await setup(ConversationsPage, api, "/conversations?range=24h");
    const [ok, bad] = wrapper.findAll("tbody tr.item");
    expect(ok!.findAll("td")[3]!.text()).not.toBe("–");
    expect(ok!.findAll("td")[5]!.text()).toBe("–");
    expect(bad!.findAll("td")[3]!.text()).toBe("–");
    expect(bad!.findAll("td")[5]!.text()).not.toBe("–");
  });

  it("puts the summary in one Stats line and shows the filter panel until it is hidden", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "conv-1" })], nextCursor: null }];
    const { wrapper } = await setup(ConversationsPage, api, "/conversations?range=24h");
    expect(wrapper.find('[data-testid="stats"]').text()).toContain("Stats");
    const hidden = () => (wrapper.find('[data-testid="filters-panel"]').attributes("style") ?? "").includes("display: none");
    expect(hidden()).toBe(false);
    await wrapper.find('[data-testid="filters-toggle"]').trigger("click");
    expect(hidden()).toBe(true);
    localStorage.removeItem("mt.conversations.filters");
  });

  it("shows the assistant's last answer in Last output, not a generated sentence", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "conv-1", lastOutput: "Hace 18 grados y está nublado." }), conversation({ conversationId: "conv-2" })], nextCursor: null }];
    const { wrapper } = await setup(ConversationsPage, api, "/conversations");
    const rows = wrapper.findAll("tbody tr.item");
    expect(rows[0]!.text()).toContain("Hace 18 grados y está nublado.");
    expect(rows[1]!.text()).not.toContain("Answered directly");
  });

  it("titles each conversation with the user's first message and shows its cost", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "conv-1", title: "Do I need an umbrella in Bilbao?", costUsd: 0.0123 }), conversation({ conversationId: "conv-2" })], nextCursor: null }];
    api.conversationDetail = { ...conversation({ conversationId: "conv-1", title: "Do I need an umbrella in Bilbao?" }), turns: { items: [], nextCursor: null } };
    api.conversationTree = { items: [traceDetail({ roots: [node()] })], nextCursor: null };
    const { wrapper } = await setup(ConversationsPage, api, "/conversations");
    const rows = wrapper.findAll("tbody tr.item");
    expect(rows[0]!.text()).toContain("Do I need an umbrella in Bilbao?");
    expect(rows[0]!.text()).toContain("conv-1"); // the id stays visible under the title
    expect(rows[0]!.text()).toContain("$0.01");
    expect(rows[1]!.text()).toContain("conv-2"); // no content captured: the id is the name
    expect(rows[1]!.text()).toContain("–");

    await rows[0]!.trigger("click");
    await flushPromises();
    expect(wrapper.find("aside").text()).toContain("conv-1");
  });

  it("closes the panel with the cross and drops it from the URL", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    api.conversationPages = [{ items: [conversation({ conversationId: "conv-9" })], nextCursor: null }];
    api.conversationDetail = { ...conversation({ conversationId: "conv-9" }), turns: { items: [], nextCursor: null } };
    api.conversationTree = { items: [traceDetail({ roots: [node()] })], nextCursor: null };
    const { wrapper, router } = await setup(ConversationsPage, api, "/conversations");
    await wrapper.find("tbody tr").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.open).toBe("conv-9");
    await wrapper.find('[data-testid="drawer-close"]').trigger("click");
    await new Promise((resolve) => setTimeout(resolve, 250)); // la salida se anima antes de cerrar
    await flushPromises();
    expect(wrapper.find("aside").exists()).toBe(false);
    expect(router.currentRoute.value.query.open).toBeUndefined();
  });

  it("switches to traces with the view selector, storing the choice in the URL", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    const { wrapper, router } = await setup(ConversationsPage, api, "/conversations");
    expect(api.conversationCalls).toHaveLength(1);
    await wrapper.find(".mode-traces").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.group).toBe("flat");
    expect(api.listCalls).toHaveLength(1);
  });

  it("applies the status checkboxes (errors and slow) as filters in the URL", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    const { wrapper, router } = await setup(ConversationsPage, api, "/conversations?group=flat");

    await wrapper.find('[data-testid="facet-errors"]').setValue(true);
    await flushPromises();
    expect(router.currentRoute.value.query.hasErrors).toBe("1");
    expect(api.listCalls.at(-1)).toMatchObject({ hasErrors: true });

    await wrapper.find('[data-testid="facet-slow"]').setValue(true);
    await flushPromises();
    expect(router.currentRoute.value.query.min).toBe("5000");
    expect(api.listCalls.at(-1)).toMatchObject({ hasErrors: true, minDurationMs: 5000 });
  });

  it("explains an empty range and offers wider ones, with the connect guide folded", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    const { wrapper, router } = await setup(ConversationsPage, api, "/conversations");
    expect(wrapper.find("[data-testid='no-results-range']").text()).toContain("No conversations in this range");
    expect(wrapper.text()).not.toContain("No traces detected yet");
    await wrapper.find("[data-testid='widen-7d']").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.range).toBe("7d");
  });

  it("keeps the connect guide folded on any range until asked", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    const { wrapper } = await setup(ConversationsPage, api, "/conversations?range=30d");
    expect(wrapper.text()).not.toContain("No traces detected yet");
    await wrapper.find("[data-testid='connect-toggle']").trigger("click");
    expect(wrapper.text()).toContain("No traces detected yet");
    // regresión: los imports del componente se habían colado dentro de un texto de ejemplo y sus controles no se pintaban
    expect(wrapper.find(".mt-segmented").exists()).toBe(true);
    expect(wrapper.find("[data-testid='widen-90d']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='widen-7d']").exists()).toBe(false);
  });

  it("says which filters hide everything and clears them in one click", async () => {
    const api = new FakeTraceApi();
    api.overview = overview();
    const { wrapper, router } = await setup(ConversationsPage, api, "/conversations?hasErrors=1&rev=abc");
    expect(wrapper.find("[data-testid='no-results-filtered']").text()).toContain("Nothing matches these filters");
    await wrapper.find("[data-testid='clear-filters']").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.hasErrors).toBeUndefined();
    expect(router.currentRoute.value.query.rev).toBeUndefined();
  });

  it("shows an actionable message when the API is unreachable", async () => {
    const api = new FakeTraceApi();
    api.listConversations = async () => {
      throw new ApiError(0, "Sin conexión");
    };
    const { wrapper } = await setup(ConversationsPage, api, "/conversations");
    expect(wrapper.find('[role="alert"]').text()).toContain("Could not reach the API");
  });
});

