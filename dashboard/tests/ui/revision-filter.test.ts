import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { IDENTITY_API, TRACE_API } from "@/dependency-container";
import ConversationFacets from "@/ui/components/ConversationFacets.vue";
import ConversationsPage from "@/ui/pages/ConversationsPage.vue";
import { conversation, FakeIdentityApi, FakeTraceApi, summary } from "../fakes";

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

describe("filter by code version in Conversations (ADR-065)", () => {
  const api = () => {
    const a = new FakeTraceApi();
    a.revisions = { items: [{ revision: A, traces: 12, lastSeen: new Date().toISOString() }, { revision: B, traces: 1, lastSeen: new Date(Date.now() - 3_600_000).toISOString() }] };
    a.pages = [{ items: [summary({ revision: A })], nextCursor: null }];
    return a;
  };

  it("offers the commits that produced traces, with how many, instead of asking to type a hash", async () => {
    const { wrapper } = await mountList(api(), "/conversations?group=flat");
    const rows = wrapper.findAll("[data-testid=revision-filter] label").map((l) => l.text());
    expect(rows).toEqual(["3a0821312", "bbbbbbb1"]);
  });

  it("links each version to its commit when the agent declares its repository, without ticking it", async () => {
    const wrapper = mount(ConversationFacets, { global: { plugins: [Quasar] }, props: { grouped: false, hasErrors: false, slow: false, slowSeconds: 5, filters: [], versions: [{ value: A, label: "3a08213", href: `https://github.com/acme/weather/commit/${A}` }, { value: B, label: "bbbbbbb" }], version: "", harnesses: [], harness: "" } });
    const links = wrapper.findAll("[data-testid=facet-commit-link]");
    expect(links.map((l) => l.attributes("href"))).toEqual([`https://github.com/acme/weather/commit/${A}`]);
    await links[0]!.trigger("click");
    expect(wrapper.emitted("update:version")).toBeUndefined();
  });

  it("filters the list by the ticked commit and writes it in the URL", async () => {
    const a = api();
    const { wrapper, router } = await mountList(a, "/conversations?group=flat");
    await wrapper.get("[data-testid=revision-filter] input").setValue(true);
    await flushPromises();
    expect(router.currentRoute.value.query.rev).toBe(A);
    expect(a.listCalls.at(-1)).toMatchObject({ revision: A });
  });

  it("keeps a filter that arrives in the URL visible even if that commit is outside the range", async () => {
    const { wrapper } = await mountList(api(), `/conversations?group=flat&rev=${"c".repeat(40)}`);
    expect(wrapper.get("[data-testid=revision-filter]").text()).toContain("ccccccc (not in this range)");
  });
});

describe("harness column and filter in Conversations", () => {
  const api = () => {
    const a = new FakeTraceApi();
    a.conversationPages = [{ items: [conversation({ conversationId: "c-weldon", harness: "weldon", permissionsDenied: 2 }), conversation({ conversationId: "c-plain" })], nextCursor: null }];
    return a;
  };

  it("shows the harness and its denied permissions, and a dash when the conversation has no harness", async () => {
    const { wrapper } = await mountList(api(), "/conversations");
    expect(wrapper.get("[data-testid=harness-pill]").text()).toBe("weldon");
    expect(wrapper.get("[data-testid=permissions-denied]").text()).toBe("2 denied");
    expect(wrapper.findAll("[data-testid=harness-pill]")).toHaveLength(1);
  });

  it("filters by the chosen harness and writes it in the URL", async () => {
    const a = api();
    const { wrapper, router } = await mountList(a, "/conversations");
    await wrapper.get("[data-testid=harness-filter] input").setValue(true);
    await flushPromises();
    expect(router.currentRoute.value.query.harness).toBe("weldon");
    expect(a.conversationCalls.at(-1)).toMatchObject({ harness: "weldon" });
  });

  it("hides the harness filter when no conversation has a harness", async () => {
    const a = new FakeTraceApi();
    a.conversationPages = [{ items: [conversation()], nextCursor: null }];
    const { wrapper } = await mountList(a, "/conversations");
    expect(wrapper.find("[data-testid=harness-filter]").exists()).toBe(false);
  });
});
