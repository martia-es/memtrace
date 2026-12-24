import { permissionsOf } from "../permissions";
import { flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { defineComponent, h } from "vue";
import { describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { IDENTITY_API, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto, type OrganizationDto } from "@/application/identity-api";
import SettingsModal from "@/ui/components/SettingsModal.vue";
import { withGroupHeaders, type SettingsSection } from "@/ui/composables/useSettingsSections";
import { formatSettingsTarget, parseSettingsTarget } from "@/ui/composables/useSettingsModal";
import { chooseOption, optionLabels } from "./select";
import { FakeIdentityApi, FakeTraceApi } from "../fakes";

const THEME = EMPTY_THEME;

class AdminFakeIdentityApi extends FakeIdentityApi {
  constructor(
    private orgs: OrganizationDto[],
    private exps: ExperimentDto[],
  ) {
    super();
  }
  override async listOrganizations() {
    return this.orgs;
  }
  override async listExperiments() {
    return this.exps;
  }
}

const org: OrganizationDto = { id: "org-1", name: "Acme", myRole: "org_admin", permissions: permissionsOf("org_admin"), theme: THEME };
const exp: ExperimentDto = { id: "exp-1", organizationId: "org-1", name: "Support bot", serviceName: "support-bot", myRole: "org_admin", permissions: permissionsOf("org_admin"), organizationTheme: THEME };

async function setup(component: object, path: string, identity: FakeIdentityApi) {
  const routes = [
    { path: "/e/:experimentId/overview", name: "overview", component: { template: "<div />" } },
    { path: "/assistants", name: "assistants", component: { template: "<div />" } },
    { path: "/e/:experimentId/conversations", name: "conversations", component: { template: "<div />" } },
  ];
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component))) });
  const wrapper = mount(Host, {
    attachTo: document.body,
    global: {
      stubs: { teleport: true },
      plugins: [[Quasar, { plugins: { Dark, Notify } }], router],
      provide: { [TRACE_API as symbol]: new FakeTraceApi(), [IDENTITY_API as symbol]: identity },
    },
  });
  await flushPromises();
  return { wrapper, router };
}

const OPEN = "/e/exp-1/overview?settings=";
const labels = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('[data-testid="settings-nav"] .st-item-label').map((l) => l.text());

describe("settings modal", () => {
  it("the scope selector lists organizations with their experiments, plus Clients and All members", async () => {
    const { wrapper } = await setup(SettingsModal, `${OPEN}org:org-1`, new AdminFakeIdentityApi([org], [exp]));
    expect(wrapper.get('[data-testid="settings-scope"]').text()).toContain("Acme");
    await wrapper.get('[data-testid="settings-scope"]').trigger("click");
    await flushPromises();
    const menu = wrapper.get('[data-testid="settings-scope-menu"]');
    expect(menu.text()).toContain("Acme");
    expect(menu.text()).toContain("Support bot");
    expect(menu.text()).toContain("New organization");
    expect(menu.text()).toContain("Clients");
    expect(menu.text()).toContain("All members");
  });

  it("choosing an experiment in the selector switches the menu to the experiment's sections", async () => {
    const { wrapper, router } = await setup(SettingsModal, `${OPEN}org:org-1`, new AdminFakeIdentityApi([org], [exp]));
    await wrapper.get('[data-testid="settings-scope"]').trigger("click");
    await flushPromises();
    await wrapper.get('[data-testid="scope-exp-exp-1"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.settings).toBe("exp:exp-1");
    expect(labels(wrapper)).toContain("API keys");
    expect(labels(wrapper)).not.toContain("Partners");
  });

  it("an experiment opens on Connect with the env snippet for its service name", async () => {
    const identity = new AdminFakeIdentityApi([org], [exp]);
    const { wrapper } = await setup(SettingsModal, `${OPEN}exp:exp-1`, identity);
    expect(wrapper.get(".st-item.active").text()).toContain("Connect");
    expect(wrapper.text()).toContain('MEMTRACE_SERVICE_NAME="support-bot"');
    expect(wrapper.text()).toContain("<your-api-key>");
  });

  it("without any organization it offers to create the first one", async () => {
    const { wrapper } = await setup(SettingsModal, `${OPEN}members`, new AdminFakeIdentityApi([], []));
    expect(wrapper.text()).toContain("Create organization");
  });

  it("an unknown section falls back to the first one of the scope", async () => {
    const { wrapper } = await setup(SettingsModal, `${OPEN}exp:exp-1:nope`, new AdminFakeIdentityApi([org], [exp]));
    expect(wrapper.get(".st-item.active").text()).toContain("Connect");
  });

  it("groups the experiment sections and hides Members from a business profile", async () => {
    const memberExp = { ...exp, myRole: "business", permissions: permissionsOf("business") };
    const identity = new AdminFakeIdentityApi([{ ...org, myRole: null, permissions: [] }], [memberExp]);
    const { wrapper } = await setup(SettingsModal, `${OPEN}exp:exp-1`, identity);
    expect(labels(wrapper)).toEqual(["Connect", "API keys", "Score configs"]);
    expect(wrapper.findAll(".st-group").map((g) => g.text())).toEqual(["Get started", "Access and security", "Configuration"]);
  });

  it("clicking an experiment card in the organization opens that experiment", async () => {
    const { wrapper, router } = await setup(SettingsModal, `${OPEN}org:org-1`, new AdminFakeIdentityApi([org], [exp]));
    await wrapper.get('[data-testid="open-experiment-exp-1"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.settings).toBe("exp:exp-1");
  });

  it("the sidebar-less modal keeps the page below: close removes only the settings parameter", async () => {
    const { wrapper, router } = await setup(SettingsModal, `${OPEN}org:org-1&range=7d`, new AdminFakeIdentityApi([org], [exp]));
    await wrapper.get('[aria-label="Close"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ range: "7d" });
  });

  it("creating an experiment creates the agent: the card fields travel with it (ADR-054)", async () => {
    const identity = new AdminFakeIdentityApi([org], [exp]);
    const { wrapper } = await setup(SettingsModal, `${OPEN}org:org-1`, identity);
    const newButton = wrapper.findAll("button").find((b) => b.text() === "+ New experiment")!;
    await newButton.trigger("click");
    await flushPromises();
    const dialog = [...document.body.querySelectorAll("[role='dialog']")].pop()!;
    expect(dialog.textContent).toContain("An experiment is one agent");
    const type = (el: Element | null, value: string) => {
      (el as HTMLInputElement).value = value;
      el!.dispatchEvent(new Event("input"));
    };
    type(dialog.querySelector("input[placeholder^='service.name']"), "weather-assistant");
    type(dialog.querySelector("textarea"), "Answers forecasts for field teams");
    (dialog.querySelector("form") as HTMLFormElement).dispatchEvent(new Event("submit", { cancelable: true }));
    await flushPromises();
    expect(identity.createdExperiments).toEqual([
      { organizationId: "org-1", name: "weather-assistant", serviceName: "weather-assistant", profile: { description: "Answers forecasts for field teams" } },
    ]);
  });

  it("the organization keeps members and appearance for org_admin only", async () => {
    const memberOrg = { ...org, myRole: null, permissions: [] };
    const { wrapper } = await setup(SettingsModal, `${OPEN}org:org-1`, new AdminFakeIdentityApi([memberOrg], [exp]));
    expect(labels(wrapper)).toEqual(["Experiments"]);
  });

  it("the organization offers every section to an org_admin, with the experiment count", async () => {
    const { wrapper } = await setup(SettingsModal, `${OPEN}org:org-1`, new AdminFakeIdentityApi([org], [exp]));
    expect(labels(wrapper)).toEqual(["Experiments", "Members", "Approvals", "Risk & retention", "Data protection", "Partners", "AI model", "Identity", "Appearance"]);
    expect(wrapper.get('[data-testid="settings-experiments"] .st-count').text()).toBe("1");
  });

  describe("Identity tab (ADR-052)", () => {
    const open = async () => {
      const identity = new AdminFakeIdentityApi([org], [exp]);
      const { wrapper, router } = await setup(SettingsModal, "/e/exp-1/overview?settings=org:org-1:identity", identity);
      return { identity, wrapper, router };
    };

    it("is offered to org_admin only", async () => {
      const identity = new AdminFakeIdentityApi([{ ...org, myRole: null, permissions: [] }], [exp]);
      const { wrapper } = await setup(SettingsModal, "/e/exp-1/overview?settings=org:org-1:identity", identity);
      expect(wrapper.text()).not.toContain("Identity");
    });

    it("maps a provider group to a role in an experiment, and lists it", async () => {
      const { identity, wrapper } = await open();
      expect(wrapper.find("[data-testid=no-mappings]").exists()).toBe(true);
      await wrapper.get("[data-testid=mapping-group]").setValue("ai-team");
      await chooseOption(wrapper.element, "[data-testid=mapping-target]", "Support bot");
      await wrapper.get("[data-testid=add-mapping]").trigger("submit");
      await flushPromises();
      expect(identity.identity.mappings).toMatchObject([{ externalGroup: "ai-team", experimentId: "exp-1", role: "technical" }]);
      expect(wrapper.get("[data-testid=mappings]").text()).toContain("ai-team");
      expect(wrapper.get("[data-testid=mappings]").text()).toContain("Support bot");
    });

    it("offers organization roles for the whole organization and experiment roles for an experiment", async () => {
      const { wrapper } = await open();
      const roles = () => optionLabels(wrapper.element, "[data-testid=mapping-role]");
      expect(await roles()).toEqual(["org_admin"]);
      await chooseOption(wrapper.element, "[data-testid=mapping-target]", "Support bot");
      expect(await roles()).toEqual(["technical", "business"]);
    });

    it("guides the admin: hints the group id, describes the role and previews the mapping", async () => {
      const { wrapper } = await open();
      expect(wrapper.get("[data-testid=mapping-preview]").text()).toContain("this group");
      await wrapper.get("[data-testid=mapping-group]").setValue("3f2a9c1e-7b4d-4e0a-9c55-1d2e8f6a0b13");
      expect(wrapper.get("[data-testid=group-hint]").text()).toContain("Object ID");
      await wrapper.get("[data-testid=mapping-group]").setValue("AI team");
      expect(wrapper.get("[data-testid=group-hint]").text()).toContain("not the group name");
      expect(wrapper.get("[data-testid=role-description]").text()).toContain("Invites people");
      await chooseOption(wrapper.element, "[data-testid=mapping-target]", "Support bot");
      expect(wrapper.get("[data-testid=role-description]").text()).toContain("Sees traces");
      expect(wrapper.get("[data-testid=mapping-preview]").text()).toContain("Support bot");
    });

    it("warns that SCIM is unreachable on a local or non-HTTPS address", async () => {
      const identity = new AdminFakeIdentityApi([org], [exp]);
      identity.identity.scimBaseUrl = "http://0.0.0.0:3001/api/scim/v2";
      const { wrapper } = await setup(SettingsModal, "/e/exp-1/overview?settings=org:org-1:identity", identity);
      await wrapper.get("[data-testid=identity-tab-scim]").trigger("click");
      expect(wrapper.find("[data-testid=scim-warning]").exists()).toBe(true);
      const ok = await open();
      await ok.wrapper.get("[data-testid=identity-tab-scim]").trigger("click");
      expect(ok.wrapper.find("[data-testid=scim-warning]").exists()).toBe(false);
    });

    it("removes a mapping", async () => {
      const identity = new AdminFakeIdentityApi([org], [exp]);
      await identity.createExternalMapping("org-1", { externalGroup: "sales", experimentId: "exp-1", role: "business" });
      const { wrapper } = await setup(SettingsModal, "/e/exp-1/overview?settings=org:org-1:identity", identity);
      expect(wrapper.get("[data-testid=mappings]").text()).toContain("sales");
      await wrapper.get("[data-testid=remove-mapping]").trigger("click");
      await flushPromises();
      expect(identity.identity.mappings).toEqual([]);
      expect(wrapper.find("[data-testid=mappings]").exists()).toBe(false);
    });

    it("shows a SCIM token once, at creation, and can revoke it", async () => {
      const { identity, wrapper } = await open();
      await wrapper.get("[data-testid=identity-tab-scim]").trigger("click");
      expect(wrapper.get("[data-testid=scim-url]").text()).toBe("https://mt.test/api/scim/v2");
      await wrapper.get("[data-testid=create-token]").trigger("click");
      await flushPromises();
      expect(wrapper.get("[data-testid=new-token]").text()).toContain("mtscim_abcde-secret");
      expect(wrapper.get("[data-testid=tokens]").text()).toContain("mtscim_abcde");
      await wrapper.get("[data-testid=revoke-token]").trigger("click");
      await flushPromises();
      expect(identity.identity.scimTokens).toEqual([]);
    });
  });
});

describe("withGroupHeaders", () => {
  const s = (id: string, group: SettingsSection["group"]): SettingsSection => ({ id, label: id, icon: "", group });
  it("puts the group header on the first section of each group only", () => {
    const rows = withGroupHeaders([s("a", "Workspace"), s("b", "Workspace"), s("c", "Governance")]);
    expect(rows.map((r) => r.header)).toEqual(["Workspace", null, "Governance"]);
  });
});

describe("settings target in the URL", () => {
  it("round-trips every scope", () => {
    for (const target of [{ scope: "org", id: "o1" }, { scope: "org", id: "o1", section: "risk" }, { scope: "exp", id: "e1", section: "keys" }, { scope: "clients" }, { scope: "members" }, { scope: "tokens" }] as const) {
      expect(parseSettingsTarget(formatSettingsTarget(target))).toEqual(target);
    }
  });
  it("ignores anything it does not know", () => {
    for (const raw of [undefined, "", "org", "org:", "team:1", 3]) expect(parseSettingsTarget(raw)).toBeNull();
  });
});
