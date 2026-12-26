import { describe, expect, it } from "vitest";
import { TraceQueryService } from "@/application/trace-query-service";
import { FakeTraceRepository } from "../helpers";

describe("getMemReadiness", () => {
  it("adds the last analysis and its problems to what the store counts", async () => {
    const repository = new FakeTraceRepository();
    repository.memReadiness = { conversations: 10, withSignal: 4, environments: ["dev"] };
    repository.memPatterns = { ...repository.memPatterns, runAtMs: 1000 };
    const result = await new TraceQueryService(repository).getMemReadiness({ scope: { experimentId: "e1", serviceName: "s" } });
    expect(result).toEqual({ conversations: 10, withSignal: 4, environments: ["dev"], lastAnalysisAtMs: 1000, problems: 0 });
  });
});
