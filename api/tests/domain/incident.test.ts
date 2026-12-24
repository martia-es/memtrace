import { describe, expect, it } from "vitest";
import { daysLeft, dueAt, noticesDue, validateNewIncident, validateRecipients, type IncidentSeverity } from "@/domain/incident";

const AWARE = "2026-12-01T00:00:00.000Z";
const day = (n: number) => new Date(Date.parse(AWARE) + n * 86_400_000);
const incident = (severity: IncidentSeverity, over: Partial<Parameters<typeof noticesDue>[0]> = {}) => ({ awareAt: AWARE, severity, status: "open" as const, ownerUserId: "u1", ...over });
const kinds = (severity: IncidentSeverity, at: number, sent: string[] = ["assigned:u1"]) => noticesDue(incident(severity), new Set(sent), day(at)).map((n) => n.kind);

describe("incident deadlines (art. 73)", () => {
  it.each([["unassessed", 15], ["serious", 15], ["death", 10], ["widespread", 2]] as const)("%s has %i days", (severity, days) => {
    expect(daysLeft(dueAt(incident(severity)), new Date(AWARE))).toBe(days);
  });

  it("sends assigned, halfway and day before, once each", () => {
    expect(kinds("serious", 0, [])).toEqual(["assigned:u1"]);
    expect(kinds("serious", 7)).toEqual([]);
    expect(kinds("serious", 7.5)).toEqual(["halfway"]);
    expect(kinds("serious", 7.5, ["assigned:u1", "halfway"])).toEqual([]);
    expect(kinds("serious", 14, ["assigned:u1", "halfway"])).toEqual(["day_before"]);
    expect(kinds("serious", 20, ["assigned:u1", "halfway", "day_before"])).toEqual([]);
  });

  it("does not send halfway and day before together", () => {
    expect(noticesDue(incident("widespread"), new Set(["assigned:u1"]), day(1))).toEqual([{ kind: "day_before", marks: ["day_before", "halfway"] }]);
  });

  it("stops once notified, closed or dismissed", () => {
    for (const status of ["notified", "closed", "dismissed"] as const) expect(noticesDue(incident("serious", { status }), new Set(), day(14))).toEqual([]);
  });

  it("validates a new incident and the extra recipients", () => {
    const now = day(1);
    expect(() => validateNewIncident({ experimentId: "nope", title: "" }, now)).toThrow("Invalid incident");
    expect(() => validateNewIncident({ experimentId: "11111111-1111-1111-1111-111111111111", title: "x", awareAt: day(3).toISOString() }, now)).toThrow();
    expect(validateRecipients([" Legal@Acme.com ", "legal@acme.com"])).toEqual(["legal@acme.com"]);
    expect(() => validateRecipients(Array.from({ length: 11 }, (_, i) => `a${i}@b.com`))).toThrow();
  });
});
