import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { IDENTITY_API, TRACE_API } from "@/dependency-container";
import ConversationsPage from "@/ui/pages/ConversationsPage.vue";
import { conversation, FakeIdentityApi, FakeTraceApi, summary } from "../fakes";
import { chooseOption, optionLabels } from "./select";

const A = "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901";
const B = "b".repeat(40);

async function mountList(api: FakeTraceApi, path: string) {
  const stub = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/overview", name: "overview", component: stub },
      { path: "/conversations", name: "conversations", component: stub },
      { path: "/traces/:traceId", name: "trace", component: stub },
      { path: "/conversations/:conversationId", name: "conversation", component: stub },
    ],
  });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(ConversationsPage))) });
  const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: api, [IDENTITY_API as symbol]: new FakeIdentityApi() } } });
  await flushPromises();
  return { wrapper, router };
}

describe("filters, sort, scope and columns of the conversation list", () => {
  const api = () => {
    const a = new FakeTraceApi();
    a.conversationPages = [{ items: [conversation({ conversationId: "c1", activeMs: 7000, totalTokens: 900 })], nextCursor: null }];
    return a;
  };

  it("adds a latency filter typed in seconds, sends it in milliseconds and shows it as a chip", async () => {
    const a = api();
    const { wrapper, router } = await mountList(a, "/conversations");
    await wrapper.get("[data-testid=filters-toggle]").trigger("click");
    await wrapper.get("[data-testid=filter-value]").setValue("5");
    await wrapper.get("[data-testid=filter-add]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.mf).toBe("latency:gt:5000");
    expect(a.conversationCalls.at(-1)).toMatchObject({ filters: "latency:gt:5000" });
    expect(wrapper.get("[data-testid=filter-chip]").text()).toBe("Latency > 5 s ✕");
  });

  it("removes a filter with its chip", async () => {
    const a = api();
    const { wrapper, router } = await mountList(a, "/conversations?mf=tokens:gte:1000");
    expect(wrapper.get("[data-testid=filter-chip]").text()).toBe("Tokens ≥ 1000 ✕");
    await wrapper.get("[data-testid=filter-chip]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.mf).toBeUndefined();
    expect(a.conversationCalls.at(-1)?.filters).toBeUndefined();
  });

  it("sorts by a column header and flips the direction on a second click", async () => {
    const a = api();
    const { wrapper, router } = await mountList(a, "/conversations");
    const th = () => wrapper.findAll("th.sortable").find((h) => h.text().startsWith("Latency"))!;
    await th().trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.sort).toBe("latency");
    expect(a.conversationCalls.at(-1)).toMatchObject({ sort: "latency", order: "desc" });
    expect(th().attributes("aria-sort")).toBe("descending");
    await th().trigger("click");
    await flushPromises();
    expect(a.conversationCalls.at(-1)).toMatchObject({ sort: "latency", order: "asc" });
  });

  it("searches only in the chosen scope", async () => {
    const a = api();
    const { wrapper, router } = await mountList(a, "/conversations?q=refund");
    await chooseOption(wrapper.element, "[data-testid=search-scope]", "Output");
    await flushPromises();
    expect(router.currentRoute.value.query.in).toBe("output");
    expect(a.conversationCalls.at(-1)).toMatchObject({ text: "refund", searchIn: "output" });
  });

  it("hides a column from the Columns menu and remembers it", async () => {
    localStorage.removeItem("mt.conversations.columns");
    const { wrapper } = await mountList(api(), "/conversations");
    expect(wrapper.findAll("th").some((h) => h.text() === "Cost")).toBe(true);
    await wrapper.get("[data-testid=columns-btn]").trigger("click");
    await flushPromises();
    (document.body.querySelector("[data-testid=col-cost]") as HTMLElement).click();
    await flushPromises();
    expect(wrapper.findAll("th").some((h) => h.text() === "Cost")).toBe(false);
    expect(JSON.parse(localStorage.getItem("mt.conversations.columns")!)).toEqual(["cost"]);
    localStorage.removeItem("mt.conversations.columns");
  });
});

