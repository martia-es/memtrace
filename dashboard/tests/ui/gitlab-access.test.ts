import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, Quasar } from "quasar";
import { afterEach, describe, expect, it } from "vitest";
import { canDeploy } from "@/domain/assistants";
import { ASSISTANT_API } from "@/dependency-container";
import EditAssistantModal from "@/ui/components/assistants/EditAssistantModal.vue";
import { FakeAssistantApi, assistantCard } from "../fakes";

const gitlab = { url: "https://gitlab.com/acme/weather", provider: "gitlab" as const, deployWorkflow: null, prGate: false };

async function open(canGovern: boolean, configured = false) {
  const api = new FakeAssistantApi();
  api.card = assistantCard({ repo: gitlab });
  api.ciConfigured = configured;
  const wrapper = mount(EditAssistantModal, {
    props: { card: api.card, canGovern },
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }]], provide: { [ASSISTANT_API as symbol]: api } },
    attachTo: document.body,
  });
  await flushPromises();
  return { api, wrapper };
}
const el = (id: string) => document.body.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("GitLab access token (ADR-064)", () => {
  it("saves the token and shows the webhook secret once", async () => {
    const { api, wrapper } = await open(true);
    const input = document.body.querySelector('[data-testid="gitlab-token"]') as HTMLInputElement;
    expect(input.type).toBe("password");
    input.value = "glpat-abc123456";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    el("save-token")!.click();
    await flushPromises();
    expect(api.calls.find((c) => c.method === "saveCiCredential")!.args[1]).toBe("glpat-abc123456");
    expect(el("webhook-secret")!.textContent).toContain("hook-secret");
    expect(input.value).toBe("");
    wrapper.unmount();
  });

  it("is read-only without the governance permission and has no workflow field", async () => {
    const { wrapper } = await open(false, true);
    expect(el("token-status")).not.toBeNull();
    expect(el("gitlab-token")).toBeNull();
    expect(el("delete-token")).toBeNull();
    expect(el("deploy-workflow")).toBeNull();
    expect(el("pr-gate")).not.toBeNull();
    wrapper.unmount();
  });

  it("can deploy without a workflow file", () => {
    expect(canDeploy({ repo: gitlab }, { deployRef: "main" })).toBe(true);
    expect(canDeploy({ repo: gitlab }, { deployRef: null })).toBe(false);
  });
});
