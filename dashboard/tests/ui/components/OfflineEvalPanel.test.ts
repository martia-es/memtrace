import { afterEach, describe, expect, it } from "vitest";
import { computed } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, Quasar } from "quasar";
import { createMemoryHistory, createRouter } from "vue-router";
import type { RunListItemDto } from "@contract";
import type { ExperimentDto } from "@/application/identity-api";
import { CURRENT_EXPERIMENT, IDENTITY_API, TRACE_API } from "@/dependency-container";
import OfflineEvalPanel from "@/ui/components/OfflineEvalPanel.vue";
import { FakeIdentityApi, FakeTraceApi } from "../../fakes";

// Quality trends (ADR-108): el objetivo se edita en la tarjeta del evaluador y la barra lo refleja.
const experiment = (permissions: string[]) => ({ id: "e1", organizationId: "o1", name: "weather", serviceName: "weather", myRole: "technical", permissions, organizationTheme: {} }) as unknown as ExperimentDto;
const run = (): RunListItemDto =>
  ({
    id: "r1", name: "redteam", versionMajor: 1, versionMinor: 0, itemCount: 27, status: "completed", createdAt: new Date().toISOString(), revision: null, revisionDirty: null,
    runGroup: null, kind: "quality", datasetId: "d1", datasetName: "redteam",
    aggregates: [{ name: "attack_resisted", dataType: "boolean", passRate: 0.52, average: null, count: 27, judges: [] }],
  }) as RunListItemDto;

async function mountPanel(permissions: string[], identity = new FakeIdentityApi()) {
  const trace = new FakeTraceApi();
  trace.runs = { items: [run()] };
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/", component: { template: "<div />" } }] });
  const wrapper = mount(OfflineEvalPanel, {
    props: { experimentId: "e1", range: { from: new Date(0).toISOString(), to: new Date(Date.now() + 86_400_000).toISOString() } },
    attachTo: document.body,
    global: {
      plugins: [[Quasar, { plugins: { Dark, Notify } }], router],
      provide: { [TRACE_API as symbol]: trace, [IDENTITY_API as symbol]: identity, [CURRENT_EXPERIMENT as symbol]: computed(() => experiment(permissions)) },
    },
  });
  await flushPromises();
  return { wrapper, identity };
}

const button = (label: string) => Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;
const barTick = (wrapper: { get: (s: string) => { attributes: (n: string) => string | undefined } }) => wrapper.get(".bar-target").attributes("style");

afterEach(() => {
  document.body.innerHTML = "";
});

describe("Quality trends: evaluator target (ADR-108)", () => {
  it("lets a technical user edit the target from the card and moves the bar mark", async () => {
    const { wrapper, identity } = await mountPanel(["evaluator:manage"]);
    expect(barTick(wrapper)).toContain("left: 80%");

    button("Target 80% · Edit")!.click();
    await flushPromises();
    const input = document.body.querySelector("input[type=number]") as HTMLInputElement;
    input.value = "50";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    button("Save")!.click();
    await flushPromises();

    expect(identity.evaluatorTargets).toMatchObject([{ evaluatorName: "attack_resisted", targetPassRate: 0.5 }]);
    expect(barTick(wrapper)).toContain("left: 50%");
    expect(button("Target 50% · Edit")).toBeDefined();
    expect(wrapper.text()).not.toContain("Below target");
    wrapper.unmount();
  });

  it("shows the target from the API and no edit link without the permission", async () => {
    const identity = new FakeIdentityApi();
    await identity.setEvaluatorTarget("e1", "attack_resisted", 0.95);
    const { wrapper } = await mountPanel(["experiment:read"], identity);
    expect(barTick(wrapper)).toContain("left: 95%");
    expect(button("Target 95% · Edit")).toBeUndefined();
    wrapper.unmount();
  });
});
