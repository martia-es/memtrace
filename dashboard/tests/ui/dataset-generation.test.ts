import { flushPromises, mount } from "@vue/test-utils";
import { Notify, Quasar } from "quasar";
import { describe, expect, it } from "vitest";
import { TRACE_API } from "@/dependency-container";
import GenerateItemsModal from "@/ui/components/GenerateItemsModal.vue";
import { FakeTraceApi } from "../fakes";

async function setup(api: FakeTraceApi) {
  const wrapper = mount(GenerateItemsModal, {
    props: { datasetId: "ds-1", itemIds: ["i1"], nextVersion: "v3.0" },
    global: { plugins: [[Quasar, { plugins: { Notify } }]], provide: { [TRACE_API as symbol]: api }, stubs: { teleport: true } },
  });
  await flushPromises();
  return wrapper;
}

describe("GenerateItemsModal", () => {
  it("says which provider receives the items, and saves only the kept examples", async () => {
    const api = new FakeTraceApi();
    api.generatedDrafts = [
      { input: "a", expectedOutput: "1" },
      { input: [{ role: "user", content: "b" }], expectedOutput: null },
    ];
    const wrapper = await setup(api);
    expect(wrapper.text()).toContain("llm.test (test-model)");

    await wrapper.find('[data-testid="generate-run"]').trigger("click");
    await flushPromises();
    expect(wrapper.findAll('[data-testid="draft"]')).toHaveLength(2);
    expect(api.acceptCalls).toEqual([]);

    await wrapper.findAll('[data-testid="draft"] input[type="checkbox"]')[0]!.trigger("change");
    await wrapper.find('[data-testid="generate-save"]').trigger("click");
    await flushPromises();
    expect(api.acceptCalls).toEqual([{ items: [{ input: [{ role: "user", content: "b" }], expectedOutput: null }], seedItemIds: ["i1"] }]);
    expect(wrapper.emitted("added")).toHaveLength(1);
  });

  it("explains what is missing without a configured model", async () => {
    const api = new FakeTraceApi();
    api.generationInfo = { configured: false, model: "", provider: "" };
    const wrapper = await setup(api);
    expect(wrapper.text()).toContain("No AI model configured");
    expect(wrapper.find('[data-testid="generate-run"]').exists()).toBe(false);
  });
});
