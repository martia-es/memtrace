import { beforeEach, describe, expect, it } from "vitest";
import { AnnotationQueueService } from "@/application/annotation-queue-service";
import type { IdentityRepository } from "@/application/ports/identity-repository";
import { contentOfCopy, conversationOf } from "@/domain/queue-conversation";
import { FakeAnnotationQueueRepository, FakeAnnotationRepository, FakeScoreConfigRepository, FakeTraceRepository, span } from "../helpers";

const actor = { userId: "ana", experimentId: "e1", serviceName: "svc" };
const chat = (attributes: Record<string, string>) => span({ serviceName: "svc", attributes });
const spans = [
  chat({
    "gen_ai.input.messages": JSON.stringify([{ role: "system", content: "secret prompt" }, { role: "user", content: "Will it rain?" }, { role: "tool", content: "{}" }]),
    "gen_ai.output.messages": JSON.stringify([{ role: "assistant", content: "No." }]),
  }),
];
const copy = { messages: [{ role: "user", text: "Will it rain?" }, { role: "assistant", text: "No." }] };

describe("copy of the conversation in a review queue (ADR-084)", () => {
  let queues: FakeAnnotationQueueRepository;
  let traces: FakeTraceRepository;
  let service: AnnotationQueueService;
  let queueId: string;

  beforeEach(async () => {
    queues = new FakeAnnotationQueueRepository();
    traces = new FakeTraceRepository();
    traces.traces.set("t1", { spans, truncated: false });
    const configs = new FakeScoreConfigRepository();
    const identity = { getUsersByIds: async () => [], findPromotedTraces: async () => [], listExperimentMembers: async () => [{ userId: "ana", email: "a@x.com", name: "Ana", role: "member" }] } as unknown as IdentityRepository;
    service = new AnnotationQueueService(queues, configs, new FakeAnnotationRepository(), traces, identity);
    const tone = await configs.create("e1", "u1", { name: "tone", dataType: "numeric", minValue: 1, maxValue: 5, categories: null, description: null });
    queueId = (await service.create("e1", "u1", { name: "Review", instructions: null, requiredAnnotations: 1, reviewerIds: ["ana"], rubric: [{ configId: tone.id, required: true }] })).id;
  });

  it("keeps only what the user and the agent said", () => {
    expect(conversationOf(spans)).toEqual(copy);
    expect(contentOfCopy(conversationOf(spans))).toEqual({ input: [{ role: "user", content: "Will it rain?" }], output: "No." });
  });

  it("copies on add and still answers once the trace is gone", async () => {
    await service.addItems(actor, queueId, { traceIds: ["t1"] });
    traces.traces.clear();
    const [row] = (await service.getResults(actor, queueId)).items;
    expect(row).toMatchObject({ question: "Will it rain?" });
    expect(await service.conversation(actor, queueId, row!.item.id)).toEqual(copy);
  });

  it("copies older items the first time they are read, and drops the ones already gone", async () => {
    await queues.addItems(queueId, "ana", [{ targetType: "trace", traceId: "t1" }, { targetType: "trace", traceId: "gone" }]);
    const results = await service.getResults(actor, queueId);
    expect(results.total).toBe(1);
    expect(results.items.map((r) => r.item.traceId)).toEqual(["t1"]);
    expect(queues.items.map((i) => i.traceId)).toEqual(["t1"]);
  });

  it("deletes nothing when the traces cannot be read", async () => {
    await queues.addItems(queueId, "ana", [{ targetType: "trace", traceId: "gone" }]);
    traces.getTraceSpansForTraces = async () => {
      throw new Error("clickhouse down");
    };
    await expect(service.getResults(actor, queueId)).rejects.toThrow("clickhouse down");
    expect(queues.items).toHaveLength(1);
  });

  it("never drops an item that has its copy", async () => {
    await service.addItems(actor, queueId, { traceIds: ["t1"] });
    traces.traces.clear();
    expect((await service.getResults(actor, queueId)).total).toBe(1);
  });

  it("removes an item with its copy", async () => {
    await service.addItems(actor, queueId, { traceIds: ["t1"] });
    await service.removeItem("e1", queueId, queues.items[0]!.id);
    expect(queues.items).toHaveLength(0);
    expect(queues.copies.size).toBe(0);
  });
});
