import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { afterEach, describe, expect, it } from "vitest";
import { computed, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { ASSISTANT_API, CURRENT_EXPERIMENT, IDENTITY_API, PROMPT_API, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto } from "@/application/identity-api";
import PromptDetailPage from "@/ui/pages/PromptDetailPage.vue";
import ThreadDrawer from "@/ui/components/ThreadDrawer.vue";
import { permissionsOf } from "../permissions";
import { FakeAssistantApi, FakeIdentityApi, FakeTraceApi, assistantCard, deploymentDto, node, traceDetail } from "../fakes";
import { FakePromptApi, promptDetail, promptSummary, promptVersion } from "../fakes-prompts";

const experiment = (role: string): ExperimentDto => ({ id: "exp-1", organizationId: "org-1", name: "weather", serviceName: "weather-assistant", myRole: role, permissions: permissionsOf(role), organizationTheme: EMPTY_THEME });
const TRACE = "ab".repeat(16);

async function mountPage(component: object, path: string, props: Record<string, unknown>, apis: { prompts?: FakePromptApi; traces?: FakeTraceApi } = {}, role = "technical") {
  const stub = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/e/:experimentId/prompts", name: "prompts", component: stub },
      { path: "/e/:experimentId/prompts/:promptId", name: "prompt", component: stub },
      { path: "/e/:experimentId/traces/:traceId", name: "trace", component: stub },
      { path: "/e/:experimentId/conversations", name: "conversations", component: stub },
      { path: "/e/:experimentId/conversations/:conversationId", name: "conversation", component: stub },
    ],
  });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component, props))) });
  const assistants = new FakeAssistantApi();
  assistants.card = assistantCard({ chat: { path: "/chat", requestField: "message", responseField: "reply", sessionField: null, traceIdField: null }, deployments: [deploymentDto("dev", "up", { authMethod: "none" })] });
  const wrapper = mount(Host, {
    attachTo: document.body,
    global: {
      stubs: { teleport: true },
      plugins: [[Quasar, { plugins: { Dark, Notify } }], router],
      provide: {
        [TRACE_API as symbol]: apis.traces ?? new FakeTraceApi(),
        [IDENTITY_API as symbol]: new FakeIdentityApi(),
        [PROMPT_API as symbol]: apis.prompts ?? new FakePromptApi(),
        [ASSISTANT_API as symbol]: assistants,
        [CURRENT_EXPERIMENT as symbol]: computed(() => experiment(role)),
      },
    },
  });
  await flushPromises();
  return { wrapper, router };
}

const withDraft = () => {
  const api = new FakePromptApi();
  api.detail = promptDetail({
    versions: [
      promptVersion(3, "Borrador {{ciudad}}", { status: "draft", publishedAt: null, parentVersion: 2, message: "Proposed fix", origin: { kind: "fix", traceIds: [TRACE], cause: "429 Too Many Requests", rationale: "Shorter prompt, fewer tokens" } }),
      promptVersion(2, "Eres breve.\nResponde en español.", { message: "shorter" }),
      promptVersion(1, "Eres un asistente del tiempo para {{ciudad}}.\nResponde en español.", { variables: ["ciudad"], message: "first draft" }),
    ],
  });
  return api;
};

describe("drafts in the prompt page (ADR-072)", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });
  const open = (api: FakePromptApi, role = "technical", query = "") => mountPage(PromptDetailPage, `/e/exp-1/prompts/p1${query}`, { promptId: "p1" }, { prompts: api }, role);

  it("marks drafts in the version rail and opens on the latest PUBLISHED version, not on the draft", async () => {
    const { wrapper } = await open(withDraft());
    expect(wrapper.find("[data-testid='draft-3']").text()).toBe("draft");
    expect(wrapper.find("[data-testid='draft-2']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='draft-banner']").exists()).toBe(false); // v2 is selected
    expect(wrapper.find("[data-testid='version-content']").text()).toContain("Eres breve");
  });

  it("explains a draft: not reviewed, where it comes from and why, with a link to the failed trace", async () => {
    const { wrapper } = await open(withDraft());
    await wrapper.find("[data-testid='version-3']").trigger("click");
    const banner = wrapper.find("[data-testid='draft-banner']");
    expect(banner.text()).toContain("not reviewed yet");
    expect(banner.text()).toContain("429 Too Many Requests");
    expect(wrapper.find("[data-testid='draft-rationale']").text()).toContain("Shorter prompt");
    expect(banner.find("a").text()).toBe(TRACE.slice(0, 8));
  });

  it("publishes a draft", async () => {
    const api = withDraft();
    const { wrapper } = await open(api);
    await wrapper.find("[data-testid='version-3']").trigger("click");
    await wrapper.find("[data-testid='draft-publish']").trigger("click");
    await flushPromises();
    expect(api.calls.find((c) => c.method === "publishDraft")?.args).toEqual(["p1", 3]);
  });

  it("discards a draft", async () => {
    const api = withDraft();
    const { wrapper } = await open(api);
    await wrapper.find("[data-testid='version-3']").trigger("click");
    await wrapper.find("[data-testid='draft-discard']").trigger("click");
    await flushPromises();
    expect(api.calls.find((c) => c.method === "discardDraft")?.args).toEqual(["p1", 3]);
  });

  it("tests a draft in the real agent against the version it came from", async () => {
    const { wrapper } = await open(withDraft());
    await wrapper.find("[data-testid='version-3']").trigger("click");
    await wrapper.find("[data-testid='draft-test']").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-testid='pane-try']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='playground-first']").text()).toContain("v3");
    expect(wrapper.find("[data-testid='playground-second']").text()).toContain("v2");
  });

  it("only offers publish and discard to someone who can write", async () => {
    const { wrapper } = await open(withDraft(), "business");
    await wrapper.find("[data-testid='version-3']").trigger("click");
    expect(wrapper.find("[data-testid='draft-banner']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='draft-publish']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='draft-discard']").exists()).toBe(false);
  });

  it("saves the editor as a draft without publishing anything", async () => {
    const api = new FakePromptApi();
    const { wrapper } = await open(api);
    await wrapper.find("[data-testid='edit-version']").trigger("click");
    await wrapper.find("[data-testid='editor']").setValue("Eres muy breve.");
    await wrapper.find("[data-testid='save-draft']").trigger("click");
    await flushPromises();
    expect(api.calls.find((c) => c.method === "saveVersion")?.args).toEqual(["p1", { content: "Eres muy breve.", message: "", parentVersion: 2, draft: true }]);
  });

  it("never offers a draft as the target of a tag", async () => {
    const { wrapper } = await open(withDraft(), "technical");
    await flushPromises();
    await wrapper.get("[data-testid='env-menu-pre']").trigger("click");
    const select = wrapper.find("[data-testid='env-panel-pre'] .martia-sm__trigger");
    select.element.dispatchEvent(new Event("click"));
    await flushPromises();
    const options = [...wrapper.element.querySelectorAll("[data-testid='env-panel-pre'] [role='option']")].map((o) => o.textContent?.trim());
    expect(options.join(" ")).not.toContain("v3");
    expect(options.join(" ")).toContain("v2");
  });

  it("measures how far production is behind against the latest published version, not a draft", async () => {
    const api = withDraft();
    api.detail = { ...api.detail, tags: [{ tag: "pro", version: 2, updatedBy: null, updatedAt: "t" }] };
    const { wrapper } = await open(api);
    expect(wrapper.find("[data-testid='env-note-pro']").text()).toBe("Up to date"); // pro is on v2, the latest published
  });
});

describe("fix a failure (ADR-072)", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const failingTrace = (usedVersion = 1) => {
    const traces = new FakeTraceApi();
    const tool = node({ spanId: "t1", name: "get_weather", status: { code: "error", message: "429 Too Many Requests" } });
    const llm = node({
      spanId: "l1", attributes: { "memtrace.prompt.name": "weather-system", "memtrace.prompt.version": String(usedVersion) },
      content: { inputMessages: [{ role: "user", content: "¿Lloverá en Sevilla?" }], outputMessages: [{ role: "assistant", content: "No lo sé" }] },
    });
    traces.detail = traceDetail({ errorCount: 1, status: "error", roots: [node({ children: [llm, tool] })] });
    return traces;
  };
  const openFix = (apis: { prompts?: FakePromptApi; traces?: FakeTraceApi }, query = `?tab=fix&trace=${TRACE}`) => mountPage(PromptDetailPage, `/e/exp-1/prompts/p1${query}`, { promptId: "p1" }, apis);

  it("shows what failed, the case, and starts the editor from the version that trace used", async () => {
    const { wrapper } = await openFix({ traces: failingTrace(1) });
    expect(wrapper.find("[data-testid='fix-failure']").text()).toContain("get_weather");
    expect(wrapper.find("[data-testid='fix-failure']").text()).toContain("429 Too Many Requests");
    expect(wrapper.find("[data-testid='fix-failure']").text()).toContain("¿Lloverá en Sevilla?");
    expect(wrapper.find("[data-testid='fix-used']").text()).toContain("v1");
    expect((wrapper.find("[data-testid='fix-content']").element as HTMLTextAreaElement).value).toContain("Eres un asistente del tiempo");
    expect((wrapper.find("[data-testid='fix-rationale']").element as HTMLTextAreaElement).value).toContain("429 Too Many Requests");
  });

  it("saves the proposal as a draft with the failure as its origin, and never publishes", async () => {
    const prompts = new FakePromptApi();
    const { wrapper } = await openFix({ prompts, traces: failingTrace(1) });
    expect(wrapper.find("[data-testid='fix-save']").attributes("disabled")).toBeDefined(); // unchanged text: nothing to save
    await wrapper.find("[data-testid='fix-content']").setValue("Eres un asistente del tiempo para {{ciudad}}. Si la API falla, dilo.");
    await wrapper.find("[data-testid='fix-save']").trigger("click");
    await flushPromises();
    const call = prompts.calls.find((c) => c.method === "saveVersion")!;
    expect(call.args[1]).toMatchObject({
      draft: true, parentVersion: 1, message: "Proposed fix",
      origin: { traceIds: [TRACE], cause: "429 Too Many Requests" },
    });
    expect(prompts.calls.some((c) => c.method === "publishDraft")).toBe(false);
    expect(wrapper.find("[data-testid='fix-saved']").text()).toContain("not published");
  });

  it("goes from the saved draft to testing it on the same case, against the version it fixes", async () => {
    const { wrapper } = await openFix({ traces: failingTrace(1) });
    await wrapper.find("[data-testid='fix-content']").setValue("Otro texto {{ciudad}}");
    await wrapper.find("[data-testid='fix-save']").trigger("click");
    await flushPromises();
    await wrapper.find("[data-testid='fix-test']").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-testid='pane-try']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='playground-first']").text()).toContain("v3");
    expect(wrapper.find("[data-testid='playground-second']").text()).toContain("v1");
    expect((wrapper.find("[data-testid='playground-message']").element as HTMLTextAreaElement).value).toBe("¿Lloverá en Sevilla?");
  });

  it("says when the trace has no failure, and still lets you write a proposal", async () => {
    const traces = new FakeTraceApi();
    traces.detail = traceDetail({ roots: [node()] });
    const { wrapper } = await openFix({ traces });
    expect(wrapper.find("[data-testid='fix-no-failure']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='fix-unknown-version']").exists()).toBe(true);
  });

  it("starts empty when no trace is given, and points to the SDK for model-written proposals", async () => {
    const { wrapper } = await openFix({}, "?tab=fix");
    expect(wrapper.find("[data-testid='fix-failure']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='fix-tip']").text()).toContain("propose_fix");
  });
  const failure = (traceId: string, reasons: Array<"error" | "low_score" | "human_low" | "user_dislike">, input: string, error: string | null = null) => ({
    traceId, startTime: "2026-10-09T10:00:00.000Z", input, output: "No lo sé", error, prompts: [{ name: "weather-system", version: 1 }], reasons,
  });

  it("offers recent failures of every kind, and a click loads one without pasting an id", async () => {
    const prompts = new FakePromptApi();
    prompts.failures = {
      items: [failure(TRACE, ["error", "user_dislike"], "¿Lloverá en Sevilla?", "429 Too Many Requests"), failure("cd".repeat(16), ["low_score"], "¿Y mañana?")],
      scanned: 40,
      counts: { error: 1, low_score: 1, human_low: 0, user_dislike: 1 },
    };
    const { wrapper } = await openFix({ prompts, traces: failingTrace(1) }, "?tab=fix");
    expect(prompts.calls.find((c) => c.method === "getFailures")).toBeDefined();
    const cases = wrapper.findAll("[data-testid='fix-case']");
    expect(cases).toHaveLength(2);
    expect(cases[0]!.text()).toContain("¿Lloverá en Sevilla?");
    expect(cases[0]!.text()).toContain("429 Too Many Requests");
    expect(cases[0]!.text()).toContain("Error");
    expect(cases[0]!.text()).toContain("👎 from user");
    expect(cases[1]!.text()).toContain("Low score");
    expect(wrapper.find("[data-testid='fix-scanned']").text()).toContain("2 failures among the latest 40 traces");
    await cases[0]!.trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-testid='fix-picker']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='fix-failure']").text()).toContain("get_weather");
    await wrapper.find("[data-testid='fix-back']").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-testid='fix-picker']").exists()).toBe(true);
  });

  it("filters by reason, only offering the reasons that exist", async () => {
    const prompts = new FakePromptApi();
    prompts.failures = {
      items: [failure("a1".repeat(16), ["error"], "uno"), failure("b2".repeat(16), ["human_low"], "dos"), failure("c3".repeat(16), ["human_low", "low_score"], "tres")],
      scanned: 9,
      counts: { error: 1, low_score: 1, human_low: 2, user_dislike: 0 },
    };
    const { wrapper } = await openFix({ prompts }, "?tab=fix");
    expect(wrapper.find("[data-testid='fix-filter-user_dislike']").exists()).toBe(false);
    await wrapper.find("[data-testid='fix-filter-human_low']").trigger("click");
    const cases = wrapper.findAll("[data-testid='fix-case']");
    expect(cases.map((c) => c.text())).toEqual([expect.stringContaining("dos"), expect.stringContaining("tres")]);
  });

  it("shows ten at a time and lets you see the rest", async () => {
    const prompts = new FakePromptApi();
    const items = Array.from({ length: 23 }, (_, i) => failure(String(i).padStart(32, "0"), ["error"], `caso ${i}`, "boom"));
    prompts.failures = { items, scanned: 100, counts: { error: 23, low_score: 0, human_low: 0, user_dislike: 0 } };
    const { wrapper } = await openFix({ prompts }, "?tab=fix");
    expect(wrapper.findAll("[data-testid='fix-case']")).toHaveLength(10);
    await wrapper.find("[data-testid='fix-more']").trigger("click");
    await wrapper.find("[data-testid='fix-more']").trigger("click");
    expect(wrapper.findAll("[data-testid='fix-case']")).toHaveLength(23);
    expect(wrapper.find("[data-testid='fix-more']").exists()).toBe(false);
  });

  it("says so when there are no recent failures and keeps pasting an id as a fallback", async () => {
    const { wrapper } = await openFix({}, "?tab=fix");
    expect(wrapper.find("[data-testid='fix-picker-empty']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='fix-trace']").exists()).toBe(false);
    await wrapper.find("[data-testid='fix-paste-toggle']").trigger("click");
    expect(wrapper.find("[data-testid='fix-trace']").exists()).toBe(true);
  });
});


describe("fix button on the trace page (ADR-072)", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  const stamped = node({ attributes: { "memtrace.prompt.name": "weather-system", "memtrace.prompt.version": "3" } });
  const open = (errorCount: number) => {
    const traces = new FakeTraceApi();
    traces.detail = traceDetail({ errorCount, roots: [node({ children: [stamped] })] });
    const prompts = new FakePromptApi();
    prompts.list = [{ ...promptSummary("weather-system"), id: "p-weather" }];
    return mountPage(ThreadDrawer, "/e/exp-1/conversations", { kind: "trace", id: "a".repeat(32) }, { traces, prompts });
  };

  it("offers to fix a failed trace that read its prompt from the registry, and opens the Fix tab with that trace", async () => {
    const { wrapper, router } = await open(1);
    await wrapper.find("[data-testid='drawer-fix']").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.params).toMatchObject({ promptId: "p-weather" });
    expect(router.currentRoute.value.query).toMatchObject({ tab: "fix", trace: "a".repeat(32) });
  });

  it("does not offer it for a trace that did not fail", async () => {
    const { wrapper } = await open(0);
    expect(wrapper.find("[data-testid='drawer-fix']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='drawer-replay']").exists()).toBe(true);
  });
});
