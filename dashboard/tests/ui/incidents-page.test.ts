import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { Dark, Notify, QLayout, QPageContainer, Quasar } from "quasar";
import { computed, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import type { IncidentDto } from "@contract";
import { CURRENT_EXPERIMENT, IDENTITY_API, TRACE_API } from "@/dependency-container";
import { EMPTY_THEME, type ExperimentDto } from "@/application/identity-api";
import IncidentRegister from "@/ui/components/IncidentRegister.vue";
import { permissionsOf } from "../permissions";
import { FakeIdentityApi, FakeTraceApi } from "../fakes";

// Registro de incidentes graves (ADR-112)

const exp = (role: string): ExperimentDto => ({ id: "exp-1", organizationId: "org-1", name: "Health", serviceName: "health", myRole: role, permissions: permissionsOf(role), organizationTheme: EMPTY_THEME });
const incident = (over: Partial<IncidentDto> = {}): IncidentDto => ({
  id: "i1", organizationId: "org-1", experimentId: "exp-1", experimentName: "Health", riskLevel: "high", title: "Wrong dosage", description: "", severity: "serious", status: "open",
  ownerUserId: null, ownerName: null, awareAt: new Date().toISOString(), dueAt: new Date(Date.now() + 6 * 86_400_000 - 60_000).toISOString(), notifiedAt: null, alertRuleId: null, alertName: null,
  traceIds: [], createdAt: "", updatedAt: "", canManage: true, ...over,
});

let mounted: VueWrapper | undefined;
afterEach(() => {
  mounted?.unmount();
  document.body.innerHTML = "";
});

async function openPage(api: FakeIdentityApi, query = "", role = "technical") {
  const page = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/e/:experimentId/incidents", name: "incidents", component: page },
      { path: "/e/:experimentId/alerts", name: "alerts", component: page },
      { path: "/e/:experimentId/traces/:traceId", name: "trace", component: page },
      { path: "/report/:organizationId/:incidentId", name: "incident-report", component: page },
    ],
  });
  await router.push(`/e/exp-1/incidents${query}`);
  await router.isReady();
  const Host = defineComponent({ setup: () => () => h(QLayout, () => h(QPageContainer, () => h(IncidentRegister))) });
  mounted = mount(Host, {
    attachTo: document.body,
    global: { plugins: [[Quasar, { plugins: { Dark, Notify } }], router], provide: { [TRACE_API as symbol]: new FakeTraceApi(), [IDENTITY_API as symbol]: api, [CURRENT_EXPERIMENT as symbol]: computed(() => exp(role)) } },
  });
  await flushPromises();
  return mounted;
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid='${id}']`);
const click = async (id: string) => {
  q(id)!.click();
  await flushPromises();
};

describe("the incidents page", () => {
  it("lists incidents with the days left and marks one as notified", async () => {
    const api = new FakeIdentityApi();
    api.incidents = { items: [incident()], agents: [{ experimentId: "exp-1", name: "Health", people: [] }] };
    await openPage(api);
    expect(q("incident-i1")!.textContent).toContain("6 days");
    await click("open-i1");
    await click("mark-notified");
    expect(api.incidentCalls).toEqual([{ op: "update", id: "i1", body: { status: "notified" } }]);
  });

  it("opens the form from an alert with it already linked", async () => {
    const api = new FakeIdentityApi();
    api.incidents = { items: [], agents: [{ experimentId: "exp-1", name: "Health", people: [] }] };
    await openPage(api, "?new=1&alert=r1&title=Too%20many%20errors");
    await click("create-incident");
    expect(api.incidentCalls[0]).toMatchObject({ op: "create", body: { experimentId: "exp-1", title: "Too many errors", alertRuleId: "r1", ownerUserId: null } });
  });

  it("is read only without permission to manage", async () => {
    const api = new FakeIdentityApi();
    api.incidents = { items: [incident({ canManage: false })], agents: [] };
    await openPage(api, "?incident=i1", "business");
    expect(q("new-incident")).toBeNull();
    expect(q("mark-notified")).toBeNull();
    expect(q("incident-recipients")).toBeNull();
    expect(q("export-report")).not.toBeNull();
  });
});
