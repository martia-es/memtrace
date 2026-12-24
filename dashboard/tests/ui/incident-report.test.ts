import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { Quasar } from "quasar";
import { IDENTITY_API } from "@/dependency-container";
import IncidentReportPage from "@/ui/pages/IncidentReportPage.vue";
import { FakeIdentityApi } from "../fakes";

describe("the incident report", () => {
  it("shows every field and the history, and prints", async () => {
    const api = new FakeIdentityApi();
    api.incidents = {
      agents: [],
      items: [{
        id: "i1", organizationId: "org-1", experimentId: "e1", experimentName: "Health", riskLevel: "high", title: "Wrong dosage", description: "Twice the dose", severity: "death", status: "notified",
        ownerUserId: "u1", ownerName: "Ana", awareAt: "2026-12-15T09:00:00.000Z", dueAt: "2026-12-25T09:00:00.000Z", notifiedAt: "2026-12-18T09:00:00.000Z", alertRuleId: "r1", alertName: "Red team",
        traceIds: ["trace-1"], createdAt: "", updatedAt: "", canManage: false,
      }],
    };
    api.incidentEvents = [{ at: "2026-12-15T10:00:00.000Z", actor: "ana@acme.com", kind: "opened", detail: "" }];
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const page = mount(IncidentReportPage, { props: { organizationId: "org-1", incidentId: "i1" }, global: { plugins: [Quasar], provide: { [IDENTITY_API as symbol]: api } } });
    await flushPromises();
    for (const text of ["Wrong dosage", "Health", "Ana", "Twice the dose", "Red team", "trace-1", "ana@acme.com", "Death", "Notified"]) expect(page.text()).toContain(text);
    await page.find("[data-testid='print']").trigger("click");
    expect(print).toHaveBeenCalled();
    page.unmount();
  });
});
