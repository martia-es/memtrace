import { describe, expect, it } from "vitest";
import { harnessSummary, spanHarnessFields } from "@/domain/harness-view";
import { node, traceDetail } from "../fakes";

const at = (s: number) => `2026-12-15T10:00:${String(s).padStart(2, "0")}.000Z`;

const turns = () => [
  traceDetail({
    traceId: "t1",
    roots: [
      node({
        spanId: "turn", name: "turno 1", startTime: at(0), genAi: { operation: "invoke_agent" } as never,
        children: [
          node({ spanId: "m", name: "chat", startTime: at(1), genAi: { operation: "chat", requestModel: "haiku", inputTokens: 100, outputTokens: 20 } as never }),
          node({ spanId: "tool", name: "bash", startTime: at(2), genAi: { operation: "execute_tool", toolName: "bash" } as never, attributes: { "weldon.sandbox.kind": "container", "container.id": "abc", "vcs.ref.head.revision": "a1b2c3d" } }),
          node({ spanId: "no", name: "bash", startTime: at(3), attributes: { "weldon.sandbox.denied": "true", "weldon.task.id": "T-1" } }),
          node({ spanId: "ok", name: "task result approved", startTime: at(4), attributes: { "weldon.approval.decision": "approved", "weldon.approval.kind": "result", "weldon.approval.by": "marta" } }),
          node({ spanId: "ch", name: "task change", startTime: at(5), attributes: { "weldon.change.files": '["a.ts","b.ts"]', "weldon.change.outside": '["c.ts"]' } }),
          node({ spanId: "x", name: "internal", startTime: at(6) }),
        ],
      }),
    ],
  }),
];

describe("harness view", () => {
  const spans = () => turns()[0]!.roots[0]!.children;

  it("groups a span's non-core attributes by prefix and does not repeat gen_ai, memtrace or enduser", () => {
    const tool = spans().find((n) => n.spanId === "tool")!;
    tool.attributes = { ...tool.attributes, "gen_ai.conversation.id": "c", "memtrace.step_type": "agent", "enduser.id": "u" };
    const groups = spanHarnessFields(tool);
    expect(groups.map((g) => g.prefix)).toEqual(["container", "vcs.ref", "weldon.sandbox"]);
    expect(groups.find((g) => g.prefix === "vcs.ref")!.fields).toEqual([{ key: "head.revision", value: "a1b2c3d" }]);
    expect(groups.flatMap((g) => g.fields.map((f) => f.key))).not.toContain("conversation.id");
  });

  it("returns nothing for a span without harness attributes", () => {
    expect(spanHarnessFields(spans().find((n) => n.spanId === "x")!)).toEqual([]);
    expect(spanHarnessFields(node({ attributes: { "gen_ai.operation.name": "chat" } }))).toEqual([]);
  });

  it("counts sandboxes, changed files and permissions", () => {
    expect(harnessSummary(turns())).toEqual({ sandboxes: 1, files: 2, permissionsOk: 1, permissionsDenied: 1 });
  });
});
