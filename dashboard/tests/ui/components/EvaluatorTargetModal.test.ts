import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, Quasar } from "quasar";
import { IDENTITY_API } from "@/dependency-container";
import EvaluatorTargetModal from "@/ui/components/EvaluatorTargetModal.vue";
import { FakeIdentityApi } from "../../fakes";

function mountModal(current: number | null, api = new FakeIdentityApi()) {
  const wrapper = mount(EvaluatorTargetModal, {
    props: { experimentId: "e1", evaluatorName: "attack_resisted", current },
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }]], provide: { [IDENTITY_API as symbol]: api } },
    attachTo: document.body,
  });
  return { wrapper, api };
}

/** El modal se teletransporta al body: se busca ahí, no dentro del wrapper. */
const input = () => document.body.querySelector("input") as HTMLInputElement;
async function type(value: string) {
  input().value = value;
  input().dispatchEvent(new Event("input"));
  await flushPromises();
}

afterEach(() => {
  document.body.innerHTML = "";
});

const button = (label: string) => Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

describe("EvaluatorTargetModal (ADR-106)", () => {
  it("saves the percentage as a 0-1 fraction on the evaluator, not on a score config", async () => {
    const { wrapper, api } = mountModal(null);
    await type("95");
    button("Save")!.click();
    await flushPromises();
    expect(api.evaluatorTargets).toMatchObject([{ evaluatorName: "attack_resisted", targetPassRate: 0.95 }]);
    expect(wrapper.emitted("saved")).toHaveLength(1);
    expect(wrapper.emitted("close")).toHaveLength(1);
    wrapper.unmount();
  });

  it("starts from the current target and goes back to the default with one click", async () => {
    const api = new FakeIdentityApi();
    await api.setEvaluatorTarget("e1", "attack_resisted", 0.9);
    const { wrapper } = mountModal(0.9, api);
    expect(input().value).toBe("90");
    button("Use default (80%)")!.click();
    await flushPromises();
    expect(api.evaluatorTargets).toEqual([]);
    wrapper.unmount();
  });

  it("does not offer to reset when the evaluator already uses the default, and blocks invalid values", async () => {
    const { wrapper, api } = mountModal(null);
    expect(button("Use default (80%)")).toBeUndefined();
    await type("150");
    expect(button("Save")!.disabled).toBe(true);
    expect(api.evaluatorTargets).toEqual([]);
    wrapper.unmount();
  });
});
