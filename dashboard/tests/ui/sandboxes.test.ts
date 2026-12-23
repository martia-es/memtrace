import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { IDENTITY_API, TRACE_API } from "@/dependency-container";
import SandboxesPage from "@/ui/pages/SandboxesPage.vue";
import { FakeIdentityApi, FakeTraceApi } from "../fakes";

const sandbox = (id: string, over = {}) => ({
  id, harness: "weldon", taskId: "T-0007", conversationId: "c1", firstSeen: "2026-12-15T10:00:00.000Z", lastSignal: new Date(Date.now() - 60_000).toISOString(),
  lastEvent: "started" as const, state: "running" as const, commands: 4, denied: 1, network: "setup", image: "img", ...over,
});

async function mountPage(api: FakeTraceApi, path = "/sandboxes") {
  const stub = { template: "<div />" };
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/sandboxes", name: "sandboxes", component: stub }, { path: "/conversations/:conversationId", name: "conversation", component: stub }] });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(SandboxesPage))) });
  const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: api, [IDENTITY_API as symbol]: new FakeIdentityApi() } } });
  await flushPromises();
  return { wrapper, router };
}

describe("Sandboxes page", () => {
  const api = () => {
    const a = new FakeTraceApi();
    a.sandboxes = { total: 120, counts: { all: 120, running: 1, stopped: 118, no_signal: 1 }, harnesses: ["weldon"], items: [sandbox("weldon-a-t-0007"), sandbox("weldon-a-t-0006", { state: "stopped", lastEvent: "stopped", denied: 0 }), sandbox("weldon-a-t-0005", { state: "no_signal", lastSignal: new Date(Date.now() - 5 * 3_600_000).toISOString() })] };
    a.sandboxDetail = { ...sandbox("weldon-a-t-0007"), truncated: false, activity: [{ spanId: "s1", traceId: "t1", conversationId: "c1", time: "2026-12-15T10:00:05.000Z", name: "bash", event: null, tool: "bash", denied: false, failed: false, detail: "{\"command\":\"npm test\"}", result: "all passed", durationMs: 1200, exitCode: 0 }, { spanId: "s2", traceId: "t1", conversationId: "c1", time: "2026-12-15T10:00:09.000Z", name: "bash", event: null, tool: "bash", denied: true, failed: false, detail: null, result: null, durationMs: 0, exitCode: null }] };
    return a;
  };

  it("lists the sandboxes with the state of their last signal, including 'No signal'", async () => {
    const { wrapper } = await mountPage(api());
    expect(wrapper.find("table.martia-table [data-testid=\"sandbox-row\"]").exists()).toBe(true);
    const states = wrapper.findAll('[data-testid="sandbox-state"]').map((s) => s.text());
    expect(states).toEqual(["In use", "Stopped", "No signal"]);
    await wrapper.get('[data-testid="state-note-toggle"]').trigger("click");
    expect(wrapper.get('[data-testid="state-note"]').text()).toContain("Closed or stopped by the harness");
    expect(wrapper.get('[data-testid="state-note"]').text()).toContain("does not see the container");
  });

  it("filters by state on the server, with the counts of every sandbox", async () => {
    const a = api();
    const { wrapper } = await mountPage(a);
    const filter = wrapper.get('[data-testid="sandbox-state-filter"]');
    expect(filter.text()).toContain("118");
    await filter.findAll("button").find((button) => button.text().startsWith("Stopped"))!.trigger("click");
    await flushPromises();
    expect(a.sandboxCalls.at(-1)).toMatchObject({ state: "stopped", page: 1 });
  });

  it("pages through the sandboxes and searches from the first page", async () => {
    const a = api();
    const { wrapper } = await mountPage(a);
    expect(wrapper.text()).toContain("1–3 of 120");
    await wrapper.get('[data-testid="page-next"]').trigger("click");
    await flushPromises();
    expect(a.sandboxCalls.at(-1)).toMatchObject({ page: 2 });
    vi.useFakeTimers();
    await wrapper.get('input[data-testid="sandbox-search"]').setValue("t-0006");
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    await flushPromises();
    expect(a.sandboxCalls.at(-1)).toMatchObject({ search: "t-0006", page: 1 });
  });

  it("opens the console under the clicked row, filters it and closes it again", async () => {
    const { wrapper } = await mountPage(api());
    expect(wrapper.find('[data-testid="sandbox-log"]').exists()).toBe(false);
    const row = () => wrapper.findAll('[data-testid="sandbox-row"]')[0]!;
    await row().trigger("click");
    await flushPromises();
    expect(wrapper.findAll('[data-testid="sandbox-activity"]')).toHaveLength(2);
    await wrapper.get('input[data-testid="sandbox-find"]').setValue("npm test");
    expect(wrapper.findAll('[data-testid="sandbox-activity"]')).toHaveLength(1);
    await wrapper.get('input[data-testid="sandbox-find"]').setValue("");
    await wrapper.get('[data-testid="sandbox-only-errors"]').trigger("click");
    expect(wrapper.findAll('[data-testid="sandbox-activity"]')).toHaveLength(1);
    expect(wrapper.get('[data-testid="sandbox-activity"]').text()).toContain("refused");
    await row().trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="sandbox-log"]').exists()).toBe(false);
  });

  it("shows what was done in the selected sandbox, marking refused commands", async () => {
    const { wrapper, router } = await mountPage(api());
    await wrapper.findAll('[data-testid="sandbox-row"]')[0]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.sandbox).toBe("weldon-a-t-0007");
    const acts = wrapper.findAll('[data-testid="sandbox-activity"]');
    expect(acts).toHaveLength(2);
    expect(acts[0]!.text()).toContain("npm test"); // el comando, no el JSON de argumentos
    expect(acts[0]!.text()).not.toContain("{");
    expect(acts[0]!.text()).toContain("all passed"); // lo que devolvió, debajo de la línea
    expect(acts[1]!.text()).toContain("refused");
  });

  it("shows the activity as a log that fills the height beside the list", async () => {
    const { wrapper } = await mountPage(api());
    await wrapper.findAll('[data-testid="sandbox-row"]')[0]!.trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="sandbox-log"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="sandbox-activity"] .ts').text()).toMatch(/^\d{2}:\d{2}:\d{2}\.\d{3}$/);
  });

  it("explains how to get sandboxes when there are none", async () => {
    const empty = new FakeTraceApi();
    const { wrapper } = await mountPage(empty);
    expect(wrapper.text()).toContain("No sandboxes yet");
    expect(wrapper.find('[data-testid="sandboxes-empty"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="sandbox-harness-filter"]').exists()).toBe(false);
  });
});
