import { describe, expect, it } from "vitest";
import { ApprovedScopeService } from "@/application/approved-scope-service";
import { canonicalJson, hashContent, type ApprovedScope, type NewFinding, type ScopeContent } from "@/domain/approved-scope";

const content: ScopeContent = {
  experimentId: "e1",
  environment: "pro",
  approvedBy: { id: "u1", email: "ana@acme.test" },
  approvedAt: "2026-12-01T00:00:00.000Z",
  prompts: [{ name: "answer", version: 12, promptId: "p1" }],
  models: ["model-x"],
  connections: [],
  evaluation: null,
  note: "",
};
const contentText = canonicalJson(content);
const scope: ApprovedScope = { id: "s1", experimentId: "e1", environment: "pro", content, contentText, hash: hashContent(contentText), createdAt: content.approvedAt, supersededAt: null, mutatedAt: null, mutationReason: null };

function build(versionExists: boolean) {
  const mutated: string[] = [];
  const findings: NewFinding[] = [];
  const service = new ApprovedScopeService(
    {
      listAll: async () => [scope],
      markMutated: async (_id: string, reason: string) => void mutated.push(reason),
      recordFindings: async (f: NewFinding[]) => findings.push(...f),
    } as never,
    {} as never,
    { getExperiment: async () => ({ organizationId: "o1" }), listRunsForExperiment: async () => [] } as never,
    {} as never,
    { getVersion: async () => (versionExists ? {} : null) } as never,
  );
  return { service, mutated, findings };
}

describe("audit of approved scopes", () => {
  it("leaves an intact record alone", async () => {
    const { service, mutated } = build(true);
    expect(await service.auditAll()).toEqual({ audited: 1, mutated: 0 });
    expect(mutated).toEqual([]);
  });

  it("reopens a record whose prompt version no longer resolves", async () => {
    const { service, mutated, findings } = build(false);
    expect((await service.auditAll()).mutated).toBe(1);
    expect(mutated).toEqual(['Prompt "answer" v12 no longer resolves']);
    expect(findings).toMatchObject([{ kind: "mutation", subject: "mutation-after-landing" }]);
  });
});
