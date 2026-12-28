import { describe, expect, it } from "vitest";
import { canonicalJson, compareScope, findingsOf, hashContent, integrityProblem, type ApprovedScope, type Observation, type ScopeContent } from "@/domain/approved-scope";

const seen = { traceId: "t1", firstSeenAt: "2026-12-05T10:42:00.000Z" };
const tool = (name: string, mcpServer: string | null = null) => ({ name, mcpServer, ...seen });

const content: ScopeContent = {
  experimentId: "e1",
  environment: "pro",
  approvedBy: { id: "u1", email: "ana@acme.test" },
  approvedAt: "2026-12-01T00:00:00.000Z",
  prompts: [{ name: "answer", version: 12, promptId: "p1" }],
  models: ["model-x"],
  connections: ["a", "b", "c"].map((name) => ({ kind: "tool" as const, name, via: null })),
  evaluation: null,
  note: "",
};

const observation = (over: Partial<Observation> = {}): Observation => ({
  from: "2026-12-05T00:00:00.000Z",
  to: "2026-12-06T00:00:00.000Z",
  chatSpans: 1,
  chatWithoutModel: 0,
  chatWithoutPrompt: 0,
  toolSpans: 3,
  toolsWithoutName: 0,
  prompts: [{ name: "answer", version: 12, ...seen }],
  models: [{ name: "model-x", ...seen }],
  tools: [tool("a"), tool("b"), tool("c")],
  agents: [],
  ...over,
});

const stored = (): ApprovedScope => {
  const contentText = canonicalJson(content);
  return { id: "s1", experimentId: "e1", environment: "pro", content, contentText, hash: hashContent(contentText), createdAt: content.approvedAt, supersededAt: null, mutatedAt: null, mutationReason: null };
};

describe("compareScope", () => {
  it("matches when the spans name exactly what was approved", () => {
    expect(compareScope(content, observation()).status).toBe("match");
  });

  it("reports another prompt version with both versions and the first trace", () => {
    const check = compareScope(content, observation({ prompts: [{ name: "answer", version: 13, ...seen }] }));
    expect(findingsOf(stored(), check)).toMatchObject([{ kind: "prompt", subject: "answer", approved: "v12", observed: "v13", traceId: "t1", firstSeenAt: seen.firstSeenAt }]);
  });

  it("reports a fourth tool as an undeclared connection", () => {
    const check = compareScope(content, observation({ tools: [tool("a"), tool("b"), tool("c"), tool("d")] }));
    expect(findingsOf(stored(), check)).toMatchObject([{ kind: "connection", subject: "tool:d", approved: null, observed: "d" }]);
  });

  it("reports an MCP server nobody approved", () => {
    const check = compareScope(content, observation({ tools: [tool("a", "rogue")] }));
    expect(findingsOf(stored(), check).map((f) => f.subject)).toEqual(["mcp_server:rogue"]);
  });

  it("is not observable, never a match, when spans do not name what is needed", () => {
    const silent = observation({ chatWithoutModel: 1, chatWithoutPrompt: 1, toolsWithoutName: 1 });
    expect(compareScope(content, silent).status).toBe("not_observable");
    expect(compareScope(content, observation({ chatSpans: 0, toolSpans: 0, prompts: [], models: [], tools: [] })).status).toBe("not_observable");
    const viaServer = { ...content, connections: [{ kind: "mcp_server" as const, name: "weather", via: null }] };
    const check = compareScope(viaServer, observation({ tools: [] }));
    expect(check.items.find((i) => i.subject === "mcp_server:weather")?.status).toBe("not_observable");
  });

  it("is not observable when the approved tool names a server and the span does not", () => {
    const viaServer = { ...content, connections: [{ kind: "tool" as const, name: "a", via: "weather" }] };
    const check = compareScope(viaServer, observation({ tools: [tool("a")] }));
    expect(check.items.find((i) => i.subject === "tool:a")?.status).toBe("not_observable");
  });

  it("does not report a rollback to a prompt version or model approved before", () => {
    const earlier = { ...content, prompts: [{ name: "answer", version: 11, promptId: "p1" }], models: ["model-w"] };
    const rolledBack = observation({ prompts: [{ name: "answer", version: 11, ...seen }], models: [{ name: "model-w", ...seen }] });
    expect(findingsOf(stored(), compareScope(content, rolledBack, [earlier]))).toEqual([]);
    expect(findingsOf(stored(), compareScope(content, rolledBack))).toHaveLength(2);
  });

  it("does not allow again a tool that an earlier approval had", () => {
    const earlier = { ...content, connections: [{ kind: "tool" as const, name: "old", via: null }] };
    const check = compareScope(content, observation({ tools: [tool("old")] }), [earlier]);
    expect(findingsOf(stored(), check).map((f) => f.subject)).toEqual(["tool:old"]);
  });
});

describe("integrityProblem", () => {
  it("accepts the signed bytes and rejects any change", () => {
    const scope = stored();
    expect(integrityProblem(scope)).toBeNull();
    expect(integrityProblem({ ...scope, contentText: scope.contentText.replace('"model-x"', '"model-y"') })).toMatch(/hash/);
    expect(integrityProblem({ ...scope, environment: "dev" })).toMatch(/another agent or environment/);
  });

  it("gives the same bytes whatever the key order", () => {
    expect(canonicalJson({ b: 1, a: [{ d: 2, c: null }] })).toBe(canonicalJson({ a: [{ c: null, d: 2 }], b: 1 }));
  });
});
