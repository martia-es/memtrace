import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, defineComponent, h, type Component } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { CURRENT_EXPERIMENT, IDENTITY_API, LESSON_API, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto } from "@/application/identity-api";
import type { MemPatternsResponse } from "@contract";
import LearningProblemPage from "@/ui/pages/LearningProblemPage.vue";
import CheckMemModal from "@/ui/components/CheckMemModal.vue";
import LessonPage from "@/ui/pages/LessonPage.vue";
import LessonTryCard from "@/ui/components/LessonTryCard.vue";
import { ASSISTANT_API } from "@/dependency-container";
import { ApiError } from "@/application/trace-api";
import { permissionsOf } from "../permissions";
import { FakeIdentityApi, FakeLessonApi, FakeTraceApi, lessonSummary } from "../fakes";

const experiment: ExperimentDto = { id: "exp-1", organizationId: "org-1", name: "weather", serviceName: "weather-assistant", myRole: "technical", permissions: permissionsOf("technical"), organizationTheme: EMPTY_THEME };

const finding = (over: Record<string, unknown>) => ({
  findingId: "f1", cause: "search | KeyError: 'id'", rule: "goal_cluster=3 > 0.5", support: 35, failures: 32, failureRate: 0.91, lift: 3.5, pValue: 1e-9,
  decisiveStep: "search_flights", decisiveError: "KeyError: 'id'", toolSequence: "", occurrenceByPrompt: {}, exampleTraceIds: ["ab".repeat(16)], ...over,
});

async function mountAt(component: Component, path: string, options: { findings?: unknown[]; lessons?: FakeLessonApi; role?: "technical" | "business" } = {}) {
  const stub = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/e/:experimentId/learning", name: "learning", component: stub },
      { path: "/e/:experimentId/learning/problems/:findingId", name: "learning-problem", component: stub },
      { path: "/e/:experimentId/learning/rules/:lessonId", name: "learning-rule", component: stub },
      { path: "/e/:experimentId/alerts", name: "alerts", component: stub },
      { path: "/e/:experimentId/traces/:traceId", name: "trace", component: stub },
    ],
  });
  await router.push(path);
  await router.isReady();
  const traces = new FakeTraceApi();
  traces.memPatterns = { runAt: "2026-11-27T04:20:00Z", episodes: 203, failed: 67, unexplained: 34, goalClusters: 10, findings: options.findings ?? [] } as unknown as MemPatternsResponse;
  const current: ExperimentDto = { ...experiment, permissions: permissionsOf(options.role ?? "technical") };
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component))) });
  const wrapper = mount(Host, {
    attachTo: document.body,
    global: {
      plugins: [[Quasar, { plugins: { Dark, Notify } }], router],
      provide: { [TRACE_API as symbol]: traces, [LESSON_API as symbol]: options.lessons ?? new FakeLessonApi(), [IDENTITY_API as symbol]: new FakeIdentityApi(), [ASSISTANT_API as symbol]: { getAssistant: async () => ({ chat: {}, deployments: [] }) }, [CURRENT_EXPERIMENT as symbol]: computed(() => current) },
    },
  });
  await flushPromises();
  return wrapper;
}

const problem = (findings: unknown[], lessons?: FakeLessonApi) => mountAt(LearningProblemPage, "/e/exp-1/learning/problems/f1", { findings, lessons });
const body = <T extends HTMLElement>(testid: string) => document.body.querySelector<T>(`[data-testid="${testid}"]`);

afterEach(() => { document.body.innerHTML = ""; });

describe("Learning: un problema", () => {
  it("sugiere una regla con el modelo, se guarda como propuesta del hallazgo", async () => {
    const lessons = new FakeLessonApi();
    const wrapper = await problem([finding({})], lessons);
    await wrapper.get('[data-testid="learning-suggest"]').trigger("click");
    await flushPromises();
    body("lesson-save")!.click();
    await flushPromises();
    expect(lessons.calls[1]?.[1]).toMatchObject({ findingId: "f1", guidance: "Ask for the city first.", match: { tools: ["search_flights"] } });
    wrapper.unmount();
  });

  it("sin modelo de IA lo explica y deja escribirla a mano", async () => {
    const lessons = new FakeLessonApi();
    lessons.draftError = new ApiError(409, "Conflict", "not configured");
    const wrapper = await problem([finding({})], lessons);
    await wrapper.get('[data-testid="learning-suggest"]').trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="learning-no-model"]').exists()).toBe(true);
    await wrapper.get('[data-testid="learning-by-hand"]').trigger("click");
    await flushPromises();
    expect(body("lesson-form")).not.toBeNull();
    wrapper.unmount();
  });

  it("enseña el código del SDK y la tendencia entre versiones del prompt", async () => {
    const wrapper = await problem([finding({ occurrenceByPrompt: { "1": 8.24, "2": 0.84 } })]);
    await wrapper.get('[data-testid="mem-finding-fix"]').trigger("click");
    expect(wrapper.get('[data-testid="mem-finding-snippet"]').text()).toContain("mem.distill(finding, llm)");
    expect(wrapper.get('[data-testid="mem-finding-trend"]').text()).toContain("v2");
    wrapper.unmount();
  });

  it("un 429 no ofrece reglas: propone vigilarlo con una alerta", async () => {
    const wrapper = await problem([finding({ cause: "chat | 429 Too Many Requests", decisiveStep: "chat", decisiveError: "429 Too Many Requests" })]);
    expect(wrapper.find('[data-testid="learning-suggest"]').exists()).toBe(false);
    expect(wrapper.find('a[href="/e/exp-1/alerts"]').exists()).toBe(true);
    wrapper.unmount();
  });
});

describe("Learning: una regla", () => {
  const rule = (status: "proposed" | "approved", environments: string[] = []) => {
    const lessons = new FakeLessonApi();
    lessons.detail = { summary: lessonSummary(status, {}, environments), evidence: [], events: [] };
    return lessons;
  };
  const open = (lessons: FakeLessonApi, role?: "business") => mountAt(LessonPage, "/e/exp-1/learning/rules/l1", { lessons, role });

  it("aprobar revisa, aprueba y activa en dev", async () => {
    const lessons = rule("proposed");
    const wrapper = await open(lessons);
    await wrapper.get('[data-testid="lesson-approve"]').trigger("click");
    await flushPromises();
    body("lesson-approve-confirm")!.click();
    await flushPromises();
    expect(lessons.calls).toEqual([["transition", "reviewed"], ["transition", "approved"], ["activate", "dev"]]);
    wrapper.unmount();
  });

  it("business puede revisar pero no aprobar ni activar", async () => {
    const wrapper = await open(rule("proposed"), "business");
    expect(wrapper.find('[data-testid="lesson-approve"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="lesson-reviewed"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it("apaga un entorno donde estaba activa", async () => {
    const lessons = rule("approved", ["dev"]);
    const wrapper = await open(lessons);
    await wrapper.get('[data-testid="lesson-env-dev"]').trigger("click");
    await flushPromises();
    expect(lessons.calls).toEqual([["deactivate", "dev"]]);
    wrapper.unmount();
  });
});

describe("Check Mem", () => {
  it("shows the five requirements", async () => {
    await mountAt(CheckMemModal, "/e/exp-1/learning");
    const rows = [...document.body.querySelectorAll("[data-testid^='check-mem-']")].map((el) => el.getAttribute("data-state"));
    expect(rows).toEqual(["bad", "bad", "bad", "bad", "bad"]);
  });
});

describe("Try a rule", () => {
  it("shows the failed conversations and why it cannot run without a deployment", async () => {
    const lessons = new FakeLessonApi();
    lessons.cases = [{ traceId: "ab".repeat(16), question: "Change my flight", answer: "Done" }];
    await mountAt(LessonTryCard, "/e/exp-1/learning", { lessons });
    expect(document.body.querySelectorAll("[data-testid='lesson-try-case']")).toHaveLength(1);
    expect(document.body.querySelector("[data-testid='lesson-try-run']")).toBeNull();
  });
});
