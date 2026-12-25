import { DOMWrapper, flushPromises, mount } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { defineComponent, h } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { ASSISTANT_API, IDENTITY_API, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto, type OrganizationDto } from "@/application/identity-api";
import AssistantsPage from "@/ui/pages/AssistantsPage.vue";
import AssistantDetailPage from "@/ui/pages/AssistantDetailPage.vue";
import AssistantChatDock from "@/ui/components/AssistantChatDock.vue";
import { useChatDock } from "@/ui/composables/useChatDock";
import { permissionsOf } from "../permissions";
import { chooseOption } from "./select";
import { FakeAssistantApi, FakeIdentityApi, FakeTraceApi, assistantCard, connectionDto, deploymentDto } from "../fakes";

const THEME = EMPTY_THEME;
const org = (role: string): OrganizationDto => ({ id: "org-1", name: "Acme", myRole: role === "org_admin" ? "org_admin" : null, permissions: permissionsOf(role), theme: THEME });
const exp = (role: string): ExperimentDto => ({ id: "exp-1", organizationId: "org-1", name: "weather", serviceName: "weather-assistant", myRole: role, permissions: permissionsOf(role), organizationTheme: THEME });

const body = () => new DOMWrapper(document.body);
type Page = Awaited<ReturnType<typeof setup>>["wrapper"];
/** the menus are painted in the body: opens one and returns where its options are */
async function openMenu(wrapper: Page, selector: string) {
  await wrapper.get(selector).trigger("click");
  await flushPromises();
  return body();
}
const envMenu = (wrapper: Page, key: string) => openMenu(wrapper, `[data-testid='deployment-${key}'] [data-testid='env-menu']`);
async function openAccess(wrapper: Page, key: string) {
  await wrapper.get(`[data-testid='deployment-${key}'] [data-testid='open-access']`).trigger("click");
  await flushPromises();
  return body();
}
// menus, panels and modals live in the body: a page left mounted would keep reacting to the clicks of the next test
afterEach(() => {
  for (const page of mounted.splice(0)) if (page.exists()) page.unmount();
  document.body.innerHTML = "";
});

/** what the person did: the summary of the page also reads (security) on load, which is not an action */
const actions = (api: FakeAssistantApi) => api.calls.filter((c) => c.method !== "getSecurity");

class Identity extends FakeIdentityApi {
  constructor(private orgs: OrganizationDto[], private exps: ExperimentDto[]) { super(); }
  override async listOrganizations() { return this.orgs; }
  override async listExperiments() { return this.exps; }
}

const mounted: ReturnType<typeof mount>[] = [];
async function setup(component: object, path: string, assistants: FakeAssistantApi, identity: FakeIdentityApi, props: Record<string, unknown> = {}, trace = new FakeTraceApi()) {
  const stub = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/assistants", name: "assistants", component: stub },
      { path: "/assistants/:expId", name: "assistant", component: stub },
      { path: "/e/:experimentId/overview", name: "overview", component: stub },
      { path: "/e/:experimentId/conversations", name: "conversations", component: stub },
      { path: "/e/:experimentId/alerts", name: "alerts", component: stub },
      { path: "/e/:experimentId/runs", name: "runs", component: stub },
      { path: "/e/:experimentId/security", name: "security", component: stub },
      { path: "/e/:experimentId/traces/:traceId", name: "trace", component: stub },
    ],
  });
  await router.push(path);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(component, props))) });
  const wrapper = mount(Host, {
    attachTo: document.body,
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: trace, [IDENTITY_API as symbol]: identity, [ASSISTANT_API as symbol]: assistants } },
  });
  mounted.push(wrapper);
  await flushPromises();
  return { wrapper, router };
}

describe("assistants catalog (ADR-053)", () => {
  const healthy = assistantCard({ experimentId: "exp-1", name: "weather-assistant" });
  const broken = assistantCard({
    experimentId: "exp-2", name: "invoice-extractor", status: "down", description: "Reads invoices",
    deployments: [deploymentDto("dev", "up"), deploymentDto("pro", "down", { healthStatusSince: "2026-10-05T14:02:00.000Z", access: { everyone: true, groups: 0, users: 0 } })],
    connectionCounts: { mcpServers: 1, tools: 4, agents: 0, toReview: 2 },
  });

  it("shows a presentation card per assistant with its status, environments and what needs attention", async () => {
    const api = new FakeAssistantApi();
    api.catalog = [healthy, broken];
    const { wrapper } = await setup(AssistantsPage, "/assistants", api, new Identity([org("org_admin")], [exp("technical")]));
    const cards = wrapper.findAll("[data-testid^='assistant-card-']");
    expect(cards).toHaveLength(2);
    const text = wrapper.text();
    expect(text).toContain("weather-assistant");
    expect(text).toContain("Healthy");
    expect(text).toContain("Down in PRO");
    expect(text).toContain("2 to review");
    expect(text).toContain("Everyone in the organization");
    expect(text).toContain("2 groups · 1 user");
    expect(text).toContain("OAuth 2.0 · Entra ID");
    // resumen: 3 de 4 entornos arriba, 1 caído, 2 conexiones por revisar
    expect(text).toContain("3 / 4");
    expect(text).toContain("connections to review");
  });

  it("greys the whole card when nothing is deployed, and shows a green badge for an agent that is only in DEV", async () => {
    const api = new FakeAssistantApi();
    api.catalog = [
      assistantCard({ experimentId: "exp-3", name: "just-created", deployments: [], status: null, owner: null, description: "", mcpServerNames: [], connectionCounts: { mcpServers: 0, tools: 0, agents: 0, toReview: 0 } }),
      assistantCard({ experimentId: "exp-4", name: "dev-only", deployments: [deploymentDto("dev", "up")], status: "up" }),
    ];
    const { wrapper } = await setup(AssistantsPage, "/assistants", api, new Identity([org("org_admin")], []));
    const empty = wrapper.get("[data-testid='assistant-card-just-created']");
    expect(empty.attributes("data-tone")).toBe("off");
    expect(empty.get("[data-testid='status-badge']").text()).toBe("Not deployed");
    expect(empty.get("[data-testid='status-badge']").classes()).not.toContain("ok");
    expect(empty.text()).toContain("Nothing deployed yet");
    const dev = wrapper.get("[data-testid='assistant-card-dev-only']");
    expect(dev.attributes("data-tone")).toBe("ok");
    expect(dev.get("[data-testid='status-badge']").text()).toBe("Healthy");
    expect(dev.get("[data-testid='status-badge']").classes()).toContain("ok");
    expect(dev.text()).toContain("DEV · last 24 h");
  });

  it("guides the setup of an assistant with no deployments and keeps Edit in the menu of the header", async () => {
    const api = new FakeAssistantApi();
    api.card = assistantCard({ experimentId: "exp-3", name: "just-created", deployments: [], status: null });
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-3", api, new Identity([org("org_admin")], []), { experimentId: "exp-3" });
    expect(wrapper.get("[data-testid='setup-guide']").text()).toContain("Add a deployment");
    expect(wrapper.find("[data-testid='setup-add']").exists()).toBe(true);
    const menu = await openMenu(wrapper, "[data-testid='assistant-menu']");
    expect(menu.get("[data-testid='edit-assistant']").text()).toBe("Edit details");
  });

  it("shows the MCP servers by name, the last 24 hours as bars and who can call it", async () => {
    const api = new FakeAssistantApi();
    api.catalog = [assistantCard({ connectionCounts: { mcpServers: 3, tools: 1, agents: 0, toReview: 0 }, mcpServerNames: ["a-mcp", "b-mcp", "c-mcp"] })];
    const { wrapper } = await setup(AssistantsPage, "/assistants", api, new Identity([org("org_admin")], []));
    const text = wrapper.text();
    expect(text).toContain("a-mcp");
    expect(text).toContain("b-mcp");
    expect(text).not.toContain("c-mcp");
    expect(text).toContain("+1 MCP");
    expect(text).toContain("1 tool");
    expect(text).toContain("PRO · last 24 h");
    expect(text).toContain("100%");
    expect(wrapper.findAll(".bar")).toHaveLength(36);
    // las personas del experimento: foto si la tienen, iniciales si no
    const faces = wrapper.get("[data-testid='members']");
    const photo = faces.get("img");
    expect(photo.attributes("src")).toBe("https://photos.example/marta.png");
    expect(photo.attributes("referrerpolicy")).toBe("no-referrer");
    expect(faces.findAll("img")).toHaveLength(1);
    expect(faces.text()).toContain("LU");
    expect(faces.attributes("aria-label")).toContain("Marta Fernández (Technical)");
    expect(faces.attributes("aria-label")).toContain("luis@acme.test (Business)");
  });

  it("falls back to initials when a photo does not load, and counts the people that do not fit", async () => {
    const api = new FakeAssistantApi();
    const base = assistantCard();
    api.catalog = [assistantCard({ members: { total: 7, preview: base.members.preview } })];
    const { wrapper } = await setup(AssistantsPage, "/assistants", api, new Identity([org("org_admin")], []));
    const faces = wrapper.get("[data-testid='members']");
    expect(faces.text()).toContain("+5");
    await faces.get("img").trigger("error");
    expect(faces.find("img").exists()).toBe(false);
    expect(faces.text()).toContain("MF");
  });

  it("filters by search text and by only-with-issues", async () => {
    const api = new FakeAssistantApi();
    api.catalog = [healthy, broken];
    const { wrapper } = await setup(AssistantsPage, "/assistants", api, new Identity([org("org_admin")], []));
    await wrapper.get("input[type='checkbox']").setValue(true);
    expect(wrapper.findAll("[data-testid^='assistant-card-']").map((c) => c.attributes("data-testid"))).toEqual(["assistant-card-invoice-extractor"]);
    await wrapper.get("input[type='checkbox']").setValue(false);
    await wrapper.get("input[type=search]").setValue("weather");
    expect(wrapper.findAll("[data-testid^='assistant-card-']")).toHaveLength(1);
    expect(wrapper.text()).toContain("weather-assistant");
  });

  it("opens the assistant's card when the card is clicked", async () => {
    const api = new FakeAssistantApi();
    api.catalog = [healthy];
    const { wrapper, router } = await setup(AssistantsPage, "/assistants", api, new Identity([org("org_admin")], []));
    await wrapper.get("[data-testid='assistant-card-weather-assistant']").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("assistant");
    expect(router.currentRoute.value.params.expId).toBe("exp-1");
  });

  it("explains the missing permission instead of an empty catalog", async () => {
    const { wrapper } = await setup(AssistantsPage, "/assistants", new FakeAssistantApi(), new Identity([org("technical")], []));
    expect(wrapper.text()).toContain("No access to the catalog");
    expect(wrapper.find("[data-testid='register-assistant']").exists()).toBe(false);
  });

  it("lists every experiment as an agent with no registration step, and offers to create one", async () => {
    const api = new FakeAssistantApi();
    api.catalog = [];
    const { wrapper } = await setup(AssistantsPage, "/assistants", api, new Identity([org("org_admin")], []));
    expect(wrapper.text()).toContain("No agents yet");
    expect(wrapper.text()).toContain("Every experiment is an agent");
    expect(wrapper.text()).not.toContain("Register");
    expect(wrapper.find("[data-testid='create-agent']").exists()).toBe(true);

    const technical = await setup(AssistantsPage, "/assistants", api, new Identity([{ ...org("technical"), permissions: ["governance:read"] }], []));
    expect(technical.wrapper.find("[data-testid='create-agent']").exists()).toBe(false);
  });
});

describe("assistant detail (ADR-053)", () => {
  it("opens with a summary of the agent: health sentence, key figures and links to where each one lives", async () => {
    const trace = new FakeTraceApi();
    trace.overviewByExperiment["exp-1"] = { totals: { traces: 1000, errorTraces: 20, errorRate: 0.02, costUsd: 0 } } as never;
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", new FakeAssistantApi(), new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" }, trace);
    await flushPromises();
    expect(wrapper.get("[data-testid='summary-health']").text()).toContain("healthy");
    expect(wrapper.get("[data-testid='summary-card-reliability']").text()).toContain("98.0%");
    expect(wrapper.find("[data-testid='summary-card-security']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='section-environments']").exists()).toBe(true);
  });

  it("the whole summary follows one period, this month by default, kept in the link", async () => {
    const trace = new FakeTraceApi();
    trace.overviewByExperiment["exp-1"] = { totals: { traces: 1000, errorTraces: 20, errorRate: 0.02, costUsd: 12 } } as never;
    const { wrapper, router } = await setup(AssistantDetailPage, "/assistants/exp-1", new FakeAssistantApi(), new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" }, trace);
    await flushPromises();
    expect(wrapper.get("[data-testid='summary-health']").text()).toContain("this month");
    const thirty = wrapper.findAll("[data-testid='summary-period'] button").find((b) => b.text() === "30 days")!;
    await thirty.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.period).toBe("30d");
    expect(wrapper.get("[data-testid='summary-health']").text()).toContain("in the last 30 days");
  });

  it("shows one row per environment and opens who can call it in a side panel", async () => {
    const api = new FakeAssistantApi();
    api.grants = [{ id: "g1", deploymentId: "dep-pro", subjectType: "group", userId: null, user: null, externalGroup: "Support-Agents", memberCount: 214, source: "scim", syncedAt: "2026-10-05T10:00:00.000Z" }];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("org_admin")], [exp("technical")]), { experimentId: "exp-1" });
    expect(wrapper.find("[data-testid='deployment-dev']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='deployment-pro']").exists()).toBe(true);
    expect(body().find("[data-testid='access-panel']").exists()).toBe(false);
    const access = (await openAccess(wrapper, "pro")).get("[data-testid='access-panel']").text();
    expect(access).toContain("Who can call it in PRO");
    expect(access).toContain("Support-Agents");
    expect(access).toContain("Synced by SCIM");
    expect(access).toContain("MemTrace does not enforce it");
  });

  it("shows who is in the experiment, and links to choose them only for people who can manage members", async () => {
    const withLink = await setup(AssistantDetailPage, "/assistants/exp-1", new FakeAssistantApi(), new Identity([org("org_admin")], [{ ...exp("technical"), permissions: [...permissionsOf("technical"), "member:manage"] }]), { experimentId: "exp-1" });
    const people = withLink.wrapper.get("[data-testid='people']");
    expect(people.attributes("aria-label")).toContain("Marta Fernández (Technical)");
    expect(people.attributes("aria-label")).toContain("luis@acme.test (Business)");
    expect(people.findAll("img")).toHaveLength(1);
    expect((await openMenu(withLink.wrapper, "[data-testid='assistant-menu']")).find("[data-testid='manage-people']").exists()).toBe(true);
    withLink.wrapper.unmount();

    const without = await setup(AssistantDetailPage, "/assistants/exp-1", new FakeAssistantApi(), new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" });
    expect((await openMenu(without.wrapper, "[data-testid='assistant-menu']")).find("[data-testid='manage-people']").exists()).toBe(false);
    expect(without.wrapper.text()).not.toContain("Team");
  });

  it("checks a deployment's health on demand, only for people who can manage it", async () => {
    const api = new FakeAssistantApi();
    const owner = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" });
    await (await envMenu(owner.wrapper, "pro")).get("[data-testid='check-now']").trigger("click");
    await flushPromises();
    expect(actions(api)).toEqual([{ method: "checkDeploymentNow", args: ["exp-1", "dep-pro"] }]);
    owner.wrapper.unmount();

    const reader = await setup(AssistantDetailPage, "/assistants/exp-1", new FakeAssistantApi(), new Identity([org("governance_reader")], []), { experimentId: "exp-1" });
    const menu = await envMenu(reader.wrapper, "pro");
    expect(menu.find("[data-testid='env-details']").exists()).toBe(true);
    expect(menu.find("[data-testid='check-now']").exists()).toBe(false);
    expect(menu.find("[data-testid='edit-deployment']").exists()).toBe(false);
  });

  it("lets governance remove an access but not an owner without governance:manage", async () => {
    const grants = [{ id: "g1", deploymentId: "dep-pro", subjectType: "everyone" as const, userId: null, user: null, externalGroup: null, memberCount: null, source: "manual" as const, syncedAt: null }];
    const governed = new FakeAssistantApi();
    governed.grants = grants;
    const a = await setup(AssistantDetailPage, "/assistants/exp-1", governed, new Identity([org("org_admin")], []), { experimentId: "exp-1" });
    const governedPanel = await openAccess(a.wrapper, "pro");
    expect(governedPanel.text()).toContain("Add access");
    const remove = governedPanel.findAll("button").find((b) => b.text() === "Remove")!;
    await remove.trigger("click");
    await flushPromises();
    expect(actions(governed)).toEqual([{ method: "removeGrant", args: ["exp-1", "dep-pro", "g1"] }]);
    a.wrapper.unmount();

    const owner = new FakeAssistantApi();
    owner.grants = grants;
    const b = await setup(AssistantDetailPage, "/assistants/exp-1", owner, new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" });
    const ownerPanel = await openAccess(b.wrapper, "pro");
    expect(ownerPanel.find("[data-testid='access-panel']").exists()).toBe(true);
    expect(ownerPanel.text()).not.toContain("Add access");
    expect(ownerPanel.findAll("button").some((x) => x.text() === "Remove")).toBe(false);
    expect((await envMenu(b.wrapper, "pro")).find("[data-testid='edit-deployment']").exists()).toBe(true);
    b.wrapper.unmount();
  });

  it("picks a person by searching name or email, and grants access by their user id", async () => {
    const api = new FakeAssistantApi();
    api.people = [{ userId: "u-luis", name: "Luis Pérez", email: "luis@acme.test", image: "https://photos.example/luis.png" }];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("org_admin")], []), { experimentId: "exp-1" });
    await (await openAccess(wrapper, "pro")).findAll("button").find((b) => b.text() === "Add access")!.trigger("click");
    await flushPromises();
    const modal = new DOMWrapper(document.body);
    await chooseOption(document.body, "[data-testid='grant-type']", "One person");
    const input = modal.get("[data-testid='person-picker'] input");
    await input.setValue("luis");
    await new Promise((r) => setTimeout(r, 250));
    await flushPromises();
    expect(api.calls.find((c) => c.method === "searchPeople")?.args).toEqual(["exp-1", "luis"]);
    const option = modal.get("[data-testid='person-picker'] [role='option']");
    expect(option.text()).toContain("Luis Pérez");
    expect(option.text()).toContain("luis@acme.test");
    expect(option.find("img").attributes("src")).toBe("https://photos.example/luis.png");
    await option.trigger("mousedown");
    await modal.get("form").trigger("submit");
    await flushPromises();
    expect(api.calls.find((c) => c.method === "addGrant")?.args[2]).toMatchObject({ subjectType: "user", userId: "u-luis" });
    wrapper.unmount();
  });

  it("flags connections seen in traces and lets governance approve them", async () => {
    const api = new FakeAssistantApi();
    api.card = assistantCard({ connectionCounts: { mcpServers: 0, tools: 2, agents: 1, toReview: 1 } });
    api.connections = [
      connectionDto({ id: "c1", name: "get_forecast" }),
      connectionDto({ id: "c2", name: "search_web", via: null, declared: false, status: "pending", usage: { calls: 37, errors: 3 } }),
      connectionDto({ id: "c3", kind: "agent", name: "geo-resolver", via: null, usage: null }),
    ];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1?tab=connections", api, new Identity([org("org_admin")], []), { experimentId: "exp-1" });
    await wrapper.setProps({});
    const { router } = { router: wrapper.vm.$router };
    await router.replace({ query: { tab: "connections" } });
    await flushPromises();
    expect(wrapper.get("[data-testid='attention-review']").text()).toContain("connection is waiting for an OK");
    expect(wrapper.get("[data-testid='attention-card']").classes()).toContain("todo");
    expect(wrapper.findAll(".conn")[0]!.attributes("data-testid")).toBe("connection-c2"); // pending first
    expect(wrapper.get("[data-testid='connection-c2']").text()).toContain("search_web");
    expect(wrapper.get("[data-testid='connection-c3']").text()).toContain("Not in catalog");
    const approve = wrapper.findAll("button").find((b) => b.text() === "Approve")!;
    await approve.trigger("click");
    await flushPromises();
    expect(actions(api)).toEqual([{ method: "decideConnection", args: ["exp-1", "c2", "approved", null] }]);
  });

  it("links a pending connection to its evidence trace, lets an agent be matched to the catalog and saves who is emailed", async () => {
    const api = new FakeAssistantApi();
    api.connections = [connectionDto({ id: "c9", kind: "agent", name: "packing-advisor", via: null, declared: false, status: "pending", evidenceTraceId: "t-1", usage: { calls: 3, errors: 0 } })];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("org_admin")], []), { experimentId: "exp-1" });
    await flushPromises();
    const options = await openMenu(wrapper, "[data-testid='connection-menu-c9']");
    expect(options.get("[data-testid='evidence-c9']").text()).toContain("Open evidence trace");
    expect(wrapper.get("[data-testid='connection-c9']").text()).not.toContain("not measured");
    expect((await openMenu(wrapper, "[data-testid='connections-menu']")).get("[data-testid='drift-recipients']").text()).toContain("Add recipients");
    wrapper.unmount();
  });

  it("links an agent to one of the catalog and approves it in one step", async () => {
    const api = new FakeAssistantApi();
    api.catalog = [assistantCard({ experimentId: "exp-2", name: "packing-agent" })];
    api.connections = [connectionDto({ id: "c9", kind: "agent", name: "packing-advisor", via: null, declared: false, status: "pending", usage: null })];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("org_admin")], [exp("technical")]), { experimentId: "exp-1" });
    await (await openMenu(wrapper, "[data-testid='connection-menu-c9']")).get("[data-testid='link-c9']").trigger("click");
    await flushPromises();
    expect((body().get("[data-testid='link-approve']").element as HTMLButtonElement).disabled).toBe(true);
    await chooseOption(document.body, "[data-testid='peer-c9']", "packing-agent");
    await body().get("[data-testid='link-approve']").trigger("click");
    await flushPromises();
    expect(api.calls.find((c) => c.method === "decideConnection")?.args.slice(0, 3)).toEqual(["exp-1", "c9", "approved"]);
    wrapper.unmount();
  });

  it("blocks a connection from its menu, only for governance", async () => {
    const connection = connectionDto({ id: "c2", name: "search_web", declared: false, status: "pending" });
    const api = new FakeAssistantApi();
    api.connections = [connection];
    const governed = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("org_admin")], []), { experimentId: "exp-1" });
    await (await openMenu(governed.wrapper, "[data-testid='connection-menu-c2']")).get("[data-testid='block-c2']").trigger("click");
    await flushPromises();
    expect(actions(api)).toEqual([{ method: "decideConnection", args: ["exp-1", "c2", "blocked", null] }]);
    governed.wrapper.unmount();

    const other = new FakeAssistantApi();
    other.connections = [connection];
    const owner = await setup(AssistantDetailPage, "/assistants/exp-1", other, new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" });
    expect((await openMenu(owner.wrapper, "[data-testid='connection-menu-c2']")).find("[data-testid='block-c2']").exists()).toBe(false);
    expect(owner.wrapper.findAll("button").some((b) => b.text() === "Approve")).toBe(false);
    owner.wrapper.unmount();
  });

  it("the attention card is green with nothing pending, and names the environments that are down", async () => {
    const fine = new FakeAssistantApi();
    fine.card = assistantCard({ deployments: [deploymentDto("pro", "up")], connectionCounts: { mcpServers: 0, tools: 1, agents: 0, toReview: 0 } });
    const a = await setup(AssistantDetailPage, "/assistants/exp-1", fine, new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" });
    expect(a.wrapper.get("[data-testid='attention-card']").classes()).toContain("fine");
    expect(a.wrapper.get("[data-testid='attention-card']").text()).toContain("All in order");
    a.wrapper.unmount();

    const down = new FakeAssistantApi();
    down.card = assistantCard({ deployments: [deploymentDto("dev", "up"), deploymentDto("pro", "down")] });
    const b = await setup(AssistantDetailPage, "/assistants/exp-1", down, new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" });
    expect(b.wrapper.get("[data-testid='attention-card']").classes()).toContain("todo");
    expect(b.wrapper.get("[data-testid='attention-health']").text()).toContain("PRO");
  });

  it("opens the causes and the recent changes in a side panel", async () => {
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", new FakeAssistantApi(), new Identity([org("technical")], [exp("technical")]), { experimentId: "exp-1" });
    expect(body().find("[data-testid='summary-events']").exists()).toBe(false);
    await wrapper.get("[data-testid='open-activity']").trigger("click");
    await flushPromises();
    expect(body().find("[data-testid='summary-events']").exists()).toBe(true);
    expect(body().find("[data-testid='summary-causes']").exists()).toBe(true);
    wrapper.unmount();
  });

  it("filters the connection cards by status and shows how many there are of each", async () => {
    const api = new FakeAssistantApi();
    api.connections = [
      connectionDto({ id: "c1", name: "get_forecast" }),
      connectionDto({ id: "c2", name: "search_web", declared: false, status: "pending" }),
    ];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("org_admin")], []), { experimentId: "exp-1" });
    await flushPromises();
    expect(wrapper.get("[data-testid='filter-pending']").text()).toContain("1");
    await wrapper.get("[data-testid='filter-pending']").trigger("click");
    expect(wrapper.find("[data-testid='connection-c1']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='connection-c2']").exists()).toBe(true);
    wrapper.unmount();
  });

  it("counts tool calls in the chosen range and reloads when it changes", async () => {
    const api = new FakeAssistantApi();
    api.connections = [connectionDto({ id: "c1", name: "get_forecast" })];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1?tab=connections&range=30d", api, new Identity([org("org_admin")], []), { experimentId: "exp-1" });
    await flushPromises();
    const [first] = api.connectionRanges;
    expect(new Date(first!.to).getTime() - new Date(first!.from).getTime()).toBe(30 * 86_400_000);
    await wrapper.get("[data-testid='calls-range']").trigger("click");
    await flushPromises();
    const week = [...document.body.querySelectorAll<HTMLButtonElement>(".opt")].find((b) => b.textContent?.trim() === "7 d")!;
    week.click();
    await flushPromises();
    const last = api.connectionRanges.at(-1)!;
    expect(new Date(last.to).getTime() - new Date(last.from).getTime()).toBe(7 * 86_400_000);
    wrapper.unmount();
  });
});

describe("chat with an agent (ADR-055)", () => {
  const chat = { path: "/api/chat", requestField: "message", responseField: "reply", sessionField: "session_id", traceIdField: null };
  const open = (key: string) => deploymentDto(key, "up", { authMethod: "none" });
  const owner = () => new Identity([org("technical")], [exp("technical")]);

  it("offers Talk on every environment of an agent that declares a chat path, showing the final URL", async () => {
    const api = new FakeAssistantApi();
    api.card = assistantCard({ chat, deployments: [open("dev"), open("pro")] });
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, owner(), { experimentId: "exp-1" });
    for (const key of ["dev", "pro"]) {
      const menu = await envMenu(wrapper, key);
      expect(menu.findAll("[data-testid='talk']")).toHaveLength(1);
      await wrapper.get(`[data-testid='deployment-${key}'] [data-testid='env-menu']`).trigger("click"); // close it
    }
    expect((await openAccess(wrapper, "pro")).get("[data-testid='deployment-details']").text()).toContain("/api/chat");
  });

  it("hides Talk when the agent has no chat path or the deployment needs credentials", async () => {
    const none = await setup(AssistantDetailPage, "/assistants/exp-1", new FakeAssistantApi(), owner(), { experimentId: "exp-1" });
    expect((await envMenu(none.wrapper, "pro")).find("[data-testid='talk']").exists()).toBe(false);
    expect(none.wrapper.find("[data-testid='chat-main']").exists()).toBe(false);
    none.wrapper.unmount();

    const api = new FakeAssistantApi();
    api.card = assistantCard({ chat, deployments: [deploymentDto("dev", "up", { authMethod: "oauth2" }), open("pro")] });
    const mixed = await setup(AssistantDetailPage, "/assistants/exp-1", api, owner(), { experimentId: "exp-1" });
    expect((await envMenu(mixed.wrapper, "dev")).find("[data-testid='talk']").exists()).toBe(false);
    expect((await envMenu(mixed.wrapper, "pro")).find("[data-testid='talk']").exists()).toBe(true);
  });

  it("opens the dock from Talk and sends messages to that environment, keeping the session", async () => {
    const api = new FakeAssistantApi();
    api.card = assistantCard({ chat, deployments: [open("dev"), open("pro")] });
    useChatDock().close();
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, owner(), { experimentId: "exp-1" });
    const dock = await setup(AssistantChatDock, "/assistants/exp-1", api, owner());
    await (await envMenu(wrapper, "dev")).get("[data-testid='talk']").trigger("click");
    await flushPromises();
    expect(dock.wrapper.get("[data-testid='chat-dock']").text()).toContain("DEV");
    await wrapper.get("[data-testid='chat-main']").trigger("click"); // the main button prefers production
    await flushPromises();
    expect(dock.wrapper.get("[data-testid='chat-dock']").text()).toContain("PRO");

    for (const text of ["Rain in Valencia?", "And tomorrow?"]) {
      await dock.wrapper.get("[data-testid='chat-input']").setValue(text);
      await dock.wrapper.get("[data-testid='chat-send']").trigger("click");
      await flushPromises();
    }
    expect(api.calls.filter((c) => c.method === "chat").map((c) => c.args)).toEqual([
      ["exp-1", "dep-pro", "Rain in Valencia?", null],
      ["exp-1", "dep-pro", "And tomorrow?", "s-1"],
    ]);
    expect(dock.wrapper.text()).toContain("Sunny, 21 °C");

    await dock.wrapper.get("[data-testid='chat-close']").trigger("click");
    expect(dock.wrapper.find("[data-testid='chat-dock']").exists()).toBe(false);
  });

  it("shows an agent failure as an error bubble instead of a reply", async () => {
    const api = new FakeAssistantApi();
    api.chatReply = new Error("The agent did not respond: Connection refused");
    useChatDock().open({ experimentId: "exp-1", deploymentId: "dep-dev", agentName: "weather-assistant", environmentLabel: "DEV" });
    const dock = await setup(AssistantChatDock, "/assistants/exp-1", api, owner());
    await dock.wrapper.get("[data-testid='chat-input']").setValue("hola");
    await dock.wrapper.get("[data-testid='chat-send']").trigger("click");
    await flushPromises();
    expect(dock.wrapper.find(".msg.error").text()).toContain("Connection refused");
    useChatDock().close();
  });

  it("offers thumbs only when the agent returns the trace id, and saves the vote on that trace (ADR-062)", async () => {
    const trace = "0af7651916cd43dd8448eb211c80319c";
    const api = new FakeAssistantApi();
    useChatDock().open({ experimentId: "exp-1", deploymentId: "dep-dev", agentName: "weather-assistant", environmentLabel: "DEV" });
    const dock = await setup(AssistantChatDock, "/assistants/exp-1", api, owner());
    const ask = async (text: string) => {
      await dock.wrapper.get("[data-testid='chat-input']").setValue(text);
      await dock.wrapper.get("[data-testid='chat-send']").trigger("click");
      await flushPromises();
    };

    await ask("sin traza");
    expect(dock.wrapper.find("[data-testid='vote-up']").exists()).toBe(false);

    api.chatTraceId = trace;
    await ask("con traza");
    await dock.wrapper.get("[data-testid='vote-down']").trigger("click");
    await flushPromises();
    expect(api.calls.filter((c) => c.method === "sendFeedback").map((c) => c.args)).toEqual([["exp-1", trace, -1]]);
    expect(dock.wrapper.get("[data-testid='vote-down']").classes()).toContain("on");

    await dock.wrapper.get("[data-testid='vote-up']").trigger("click"); // cambiar de opinión
    await flushPromises();
    expect(api.calls.filter((c) => c.method === "sendFeedback").map((c) => c.args[2])).toEqual([-1, 1]);
    expect(dock.wrapper.get("[data-testid='vote-up']").classes()).toContain("on");
    useChatDock().close();
  });

  it("maximizes the dock into a full-screen popup and restores it", async () => {
    useChatDock().open({ experimentId: "exp-1", deploymentId: "dep-dev", agentName: "weather-assistant", environmentLabel: "DEV" });
    const dock = await setup(AssistantChatDock, "/assistants/exp-1", new FakeAssistantApi(), owner());
    expect(dock.wrapper.get("[data-testid='chat-dock']").classes()).not.toContain("max");
    await dock.wrapper.get("[data-testid='chat-maximize']").trigger("click");
    expect(dock.wrapper.get("[data-testid='chat-dock']").classes()).toContain("max");
    expect(dock.wrapper.find(".backdrop").exists()).toBe(true);
    await dock.wrapper.get("[data-testid='chat-maximize']").trigger("click");
    expect(dock.wrapper.get("[data-testid='chat-dock']").classes()).not.toContain("max");
    useChatDock().close();
  });
});

describe("deploy from MemTrace (ADR-064)", () => {
  const repo = { url: "https://github.com/acme/weather", provider: "github" as const, deployWorkflow: "deploy.yml", prGate: false };
  const card = (over = {}) => assistantCard({ repo, deployments: [deploymentDto("pro", "up", { deployRef: "main" })], ...over });
  const technical = () => new Identity([org("technical")], [{ ...exp("technical"), permissions: permissionsOf("technical") }]);

  it("offers Deploy only with a repository, a workflow and a branch for the environment", async () => {
    const full = new FakeAssistantApi();
    full.card = card();
    const ok = await setup(AssistantDetailPage, "/assistants/exp-1", full, technical(), { experimentId: "exp-1" });
    expect((await envMenu(ok.wrapper, "pro")).find("[data-testid='deploy']").exists()).toBe(true);
    ok.wrapper.unmount();

    for (const missing of [{ repo: null }, { repo: { ...repo, deployWorkflow: null, prGate: false } }, { deployments: [deploymentDto("pro", "up")] }, { repo: { ...repo, provider: "bitbucket" as const, url: "https://bitbucket.org/a/b" } }]) {
      const api = new FakeAssistantApi();
      api.card = card(missing);
      const page = await setup(AssistantDetailPage, "/assistants/exp-1", api, technical(), { experimentId: "exp-1" });
      expect((await envMenu(page.wrapper, "pro")).find("[data-testid='deploy']").exists()).toBe(false);
      page.wrapper.unmount();
    }
  });

  it("does not offer Deploy to someone without deploy:run", async () => {
    const api = new FakeAssistantApi();
    api.card = card();
    const business = new Identity([org("business")], [{ ...exp("business"), permissions: permissionsOf("business") }]);
    const page = await setup(AssistantDetailPage, "/assistants/exp-1", api, business, { experimentId: "exp-1" });
    expect((await envMenu(page.wrapper, "pro")).find("[data-testid='deploy']").exists()).toBe(false);
  });

  it("shows the commit and the verdict, and deploys when the evaluation passed", async () => {
    const api = new FakeAssistantApi();
    api.card = card();
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, technical(), { experimentId: "exp-1" });
    await (await envMenu(wrapper, "pro")).get("[data-testid='deploy']").trigger("click");
    await flushPromises();
    const modal = new DOMWrapper(document.body).get("[data-testid='deploy-modal']");
    expect(modal.text()).toContain("3a08213");
    expect(modal.get("[data-testid='gate-verdict']").text()).toBe("Evaluation passed");
    await modal.get("[data-testid='deploy-confirm']").trigger("click");
    await flushPromises();
    expect(api.calls.find((c) => c.method === "deploy")?.args).toEqual(["exp-1", "dep-pro", null]);
  });

  it("blocks a commit that was not evaluated, and says what to do", async () => {
    const api = new FakeAssistantApi();
    api.card = card();
    api.preview = { ref: "main", sha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", environment: "pro", gate: { allowed: false, verdict: "no_evaluation", sha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", requiredRuns: 1, reason: "No offline evaluation was run on this commit.", runs: [] } };
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, technical(), { experimentId: "exp-1" });
    await (await envMenu(wrapper, "pro")).get("[data-testid='deploy']").trigger("click");
    await flushPromises();
    const modal = new DOMWrapper(document.body).get("[data-testid='deploy-modal']");
    expect(modal.get("[data-testid='gate-verdict']").text()).toBe("Not evaluated");
    expect(modal.text()).toContain("No offline evaluation");
    expect((modal.get("[data-testid='deploy-confirm']").element as HTMLButtonElement).disabled).toBe(true);
    expect(modal.find("[data-testid='bypass-toggle']").exists()).toBe(false); // un técnico no puede saltarse el gate
  });

  it("lets governance skip the gate only with a written reason", async () => {
    const api = new FakeAssistantApi();
    api.card = card();
    api.preview = { ref: "main", sha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", environment: "pro", gate: { allowed: false, verdict: "failed", sha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", requiredRuns: 1, reason: "The evaluation does not pass.", runs: [{ runId: "r1", name: "weather", passed: false, failures: [{ evaluator: "exact_match", passRate: 0.6, target: 0.8 }] }] } };
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, new Identity([org("org_admin")], [{ ...exp("technical"), permissions: [...permissionsOf("technical"), "governance:manage"] }]), { experimentId: "exp-1" });
    await (await envMenu(wrapper, "pro")).get("[data-testid='deploy']").trigger("click");
    await flushPromises();
    const modal = new DOMWrapper(document.body).get("[data-testid='deploy-modal']");
    expect(modal.text()).toContain("exact_match");
    expect(modal.text()).toContain("60%");
    const confirm = () => modal.get("[data-testid='deploy-confirm']").element as HTMLButtonElement;
    expect(confirm().disabled).toBe(true);
    await modal.get("[data-testid='bypass-toggle']").setValue(true);
    expect(confirm().disabled).toBe(true); // falta el motivo
    await modal.get("[data-testid='bypass-reason'] textarea, textarea[data-testid='bypass-reason']").setValue("prod is down, hotfix");
    expect(confirm().disabled).toBe(false);
    await modal.get("[data-testid='deploy-confirm']").trigger("click");
    await flushPromises();
    expect(api.calls.find((c) => c.method === "deploy")?.args).toEqual(["exp-1", "dep-pro", "prod is down, hotfix"]);
  });

  it("shows the last deployment on the environment", async () => {
    const api = new FakeAssistantApi();
    api.card = card();
    api.deploys = [{ id: "d1", deploymentId: "dep-pro", commitSha: "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901", ref: "main", requestedBy: "u1", status: "succeeded", gateVerdict: "allowed", gateBypassed: false, bypassReason: null, providerRunUrl: null, error: null, createdAt: "2026-10-05T11:00:00.000Z", finishedAt: "2026-10-05T11:05:00.000Z" }];
    const { wrapper } = await setup(AssistantDetailPage, "/assistants/exp-1", api, technical(), { experimentId: "exp-1" });
    await (await envMenu(wrapper, "pro")).get("[data-testid='env-details']").trigger("click");
    await flushPromises();
    expect(body().get("[data-testid='deployment-details']").text()).toMatch(/Deployed · 3a08213/);
    expect(body().get("[data-testid='deployed-commit']").text()).toContain("3a08213");
  });
});
