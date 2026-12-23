import { describe, expect, it } from "vitest";
import { driftEmailContent } from "@/adapters/outbound/email/alert-emails";
import { DriftNotifier } from "@/application/drift-notifier";
import type { DriftEmail, EmailSender } from "@/application/ports/email-sender";
import { observedFrom, type DriftToEmail } from "@/domain/assistant-registry";

const item: DriftToEmail = {
  experimentId: "exp-1",
  organizationId: "org-1",
  experimentName: "weather-assistant",
  recipients: ["a@x.com", "b@x.com"],
  connections: [
    { id: "c1", kind: "mcp_server", name: "air-quality-mcp", evidenceTraceId: "abc" },
    { id: "c2", kind: "agent", name: "packing-advisor", evidenceTraceId: null },
  ],
};

function setup(options: { sentToday?: number; provider?: boolean } = {}) {
  const sent: DriftEmail[] = [];
  const marked: Array<{ ids: string[]; emailed: number }> = [];
  const email = {
    sendDriftEmail: async (p: DriftEmail) => {
      sent.push(p);
      return options.provider === false ? 0 : p.to.length;
    },
  } as unknown as EmailSender;
  const repo = {
    listDriftToEmail: async () => [item],
    markDriftEmailed: async (_id: string, ids: string[], emailed: number) => void marked.push({ ids, emailed }),
  };
  const notifier = new DriftNotifier(repo, { emailsSentSince: async () => options.sentToday ?? 0 }, email, "http://app/", () => new Date("2026-12-23T10:00:00Z"), 10);
  return { notifier, sent, marked };
}

describe("DriftNotifier", () => {
  it("sends one email per agent with every new connection and marks them", async () => {
    const { notifier, sent, marked } = setup();
    expect(await notifier.run()).toEqual({ experiments: 1, emailed: 2, failed: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.connections[0]!.traceLink).toBe("http://app/e/exp-1/traces/abc");
    expect(sent[0]!.link).toBe("http://app/assistants/exp-1?tab=connections");
    expect(marked).toEqual([{ ids: ["c1", "c2"], emailed: 2 }]);
  });

  it("respects the daily cap of the organization and retries later", async () => {
    const { notifier, sent, marked } = setup({ sentToday: 10 });
    await notifier.run();
    expect(sent).toEqual([]);
    expect(marked).toEqual([]);
  });

  it("marks nothing without an email provider", async () => {
    const { notifier, marked } = setup({ provider: false });
    await notifier.run();
    expect(marked).toEqual([]);
  });

  it("escapes names that come from traces", () => {
    const { html } = driftEmailContent({ to: [], experimentName: "x", connections: [{ kind: "tool", name: "<img src=x>", traceLink: null }], link: "http://app" });
    expect(html).not.toContain("<img");
  });
});

describe("evidence trace", () => {
  it("keeps the trace of the latest span that names the connection", () => {
    const base = { mcpServer: "s", peerAgent: null, calls: 1, errors: 0 };
    const found = observedFrom([
      { ...base, tool: "a", traceId: "new", firstSeenAt: new Date(3), lastSeenAt: new Date(4) },
      { ...base, tool: "b", traceId: "old", firstSeenAt: new Date(1), lastSeenAt: new Date(2) },
    ]);
    expect(found.find((c) => c.kind === "mcp_server")).toMatchObject({ evidenceTraceId: "new", calls: 2 });
  });
});
