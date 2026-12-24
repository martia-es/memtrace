import { describe, expect, it } from "vitest";
import { IncidentService } from "@/application/incident-service";
import { IncidentNotifier } from "@/application/incident-notifier";
import type { IncidentRepository } from "@/application/ports/incident-repository";
import type { AuditService } from "@/application/audit-service";
import type { EmailSender, IncidentEmail } from "@/application/ports/email-sender";
import { IncidentForbiddenError, IncidentNotFoundError } from "@/domain/errors";
import type { Incident } from "@/domain/incident";

const ORG = "o1";
const EXP = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const OWNER = "33333333-3333-3333-3333-333333333333";
const actor = { userId: "u", email: "u@acme.com" };

function setup(permissions: string[]) {
  const stored: Incident[] = [];
  const events: string[] = [];
  const audited: string[] = [];
  const sent: string[] = [];
  const repo = {
    list: async (_o: string, ids: string[]) => stored.filter((i) => ids.includes(i.experimentId)),
    get: async (_o: string, id: string) => stored.find((i) => i.id === id) ?? null,
    listEvents: async () => [],
    create: async (organizationId: string, _u: string, input: object, ev: Array<{ kind: string }>) => {
      stored.push({ ...(input as Incident), id: `i${stored.length}`, organizationId, experimentName: "A", riskLevel: "high", status: "open", ownerName: null, notifiedAt: null, createdAt: "", updatedAt: "" });
      events.push(...ev.map((e) => e.kind));
      return `i${stored.length - 1}`;
    },
    update: async (id: string, changes: object, ev: Array<{ kind: string }>) => {
      Object.assign(stored.find((i) => i.id === id)!, changes);
      events.push(...ev.map((e) => e.kind));
    },
    listOwnerCandidates: async () => [{ userId: OWNER, name: "Ana" }],
    listPending: async () => stored.map((incident) => ({ incident, ownerEmail: "Ana@acme.com", recipients: ["legal@acme.com"], sent: [...sent] })),
    markNotices: async (_id: string, k: string[]) => void sent.push(...k),
  } as unknown as IncidentRepository;
  const service = new IncidentService({
    repo,
    audit: { record: async (e: { action: string }) => void audited.push(e.action) } as unknown as AuditService,
    experimentsFor: async () => [{ id: EXP, organizationId: ORG, name: "A", permissions }] as never,
    alertName: async () => null,
    now: () => new Date("2026-12-24T12:00:00Z"),
  });
  return { service, repo, stored, events, audited, sent };
}

describe("IncidentService", () => {
  it("opens, updates, keeps history and audits; notified sets the date and reopening clears it", async () => {
    const { service, stored, events, audited } = setup(["incident:manage"]);
    const created = await service.create(actor, ORG, { experimentId: EXP, title: "Wrong dose", ownerUserId: OWNER });
    expect(created.dueAt).toBe("2027-01-08T12:00:00.000Z");
    await service.update(actor, ORG, created.id, { status: "notified" });
    expect(stored[0]!.notifiedAt).toBe("2026-12-24T12:00:00.000Z");
    await service.update(actor, ORG, created.id, { status: "investigating" });
    expect(stored[0]!.notifiedAt).toBeNull();
    expect(events).toEqual(["opened", "status", "status"]);
    expect(audited).toEqual(["incident.create", "incident.update", "incident.update"]);
  });

  it("lets readers look but not change, and hides other agents", async () => {
    const { service, stored } = setup(["experiment:read"]);
    await expect(service.create(actor, ORG, { experimentId: EXP, title: "x" })).rejects.toThrow(IncidentForbiddenError);
    await expect(service.create(actor, ORG, { experimentId: OTHER, title: "x" })).rejects.toThrow(IncidentNotFoundError);
    stored.push({ id: "hidden", experimentId: OTHER, awareAt: "2026-12-20T00:00:00Z", severity: "serious" } as Incident);
    await expect(service.get("u", ORG, "hidden")).rejects.toThrow(IncidentNotFoundError);
    expect((await service.list("u", ORG)).items).toEqual([]);
  });

  it("rejects an owner without access to the agent", async () => {
    const { service } = setup(["incident:manage"]);
    await expect(service.create(actor, ORG, { experimentId: EXP, title: "x", ownerUserId: OTHER })).rejects.toThrow("Invalid incident");
  });

  it("emails the owner and the extra list, once", async () => {
    const { service, repo } = setup(["incident:manage"]);
    await service.create(actor, ORG, { experimentId: EXP, title: "x", ownerUserId: OWNER });
    const mails: IncidentEmail[] = [];
    const notifier = new IncidentNotifier(repo, { sendIncidentEmail: async (m: IncidentEmail) => mails.push(m) } as unknown as EmailSender, "http://app", () => new Date("2026-12-24T13:00:00Z"));
    await notifier.run();
    await notifier.run();
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toEqual(["ana@acme.com", "legal@acme.com"]);
  });
});
