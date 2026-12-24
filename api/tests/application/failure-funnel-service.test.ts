import { describe, expect, it } from "vitest";
import type { AnnotationService } from "@/application/annotation-service";
import { FailureFunnelService } from "@/application/failure-funnel-service";
import type { ScoreRepository } from "@/application/ports/score-repository";
import type { TraceRepository } from "@/application/ports/trace-repository";
import type { UserFeedbackRepository } from "@/application/ports/user-feedback-repository";
import { inputKey } from "@/domain/failure-funnel";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const SCOPE = { experimentId: "exp", serviceName: "svc" };
const trace = (traceId: string, errorCount = 1) => ({ traceId, startTimeUs: NOW * 1000, status: "ok", errorCount, input: `q ${traceId}` });
const item = (input: string, passed: boolean) => ({ input, error: null, scores: [{ dataType: "boolean", value: String(passed) }] });
const promoted = (traceId: string, input: string) => ({ input, metadata: { promotedFrom: { traceId } } });

function build() {
  const traces = { listTraces: async () => ({ items: [trace("new"), trace("seen"), trace("saved"), trace("fixed"), trace("broken"), trace("healthy", 0)], nextCursor: null }) };
  const annotations = { listRatings: async () => [{ id: "seen", labels: 1, low: false }] };
  const identity = {
    findPromotedTraces: async () => [
      { traceId: "saved", datasetId: "d2" },
      { traceId: "fixed", datasetId: "d1" },
      { traceId: "broken", datasetId: "d1" },
    ],
    // d1 tiene dos evaluaciones (la nueva manda); d2 ninguna terminada
    listDatasetRuns: async (datasetId: string) =>
      datasetId === "d1"
        ? [{ id: "latest", datasetVersionId: "v", status: "completed", runGroup: null }, { id: "old", datasetVersionId: "v", status: "completed", runGroup: null }]
        : [{ id: "running", datasetVersionId: "v2", status: "running", runGroup: null }],
    listDatasetItems: async () => [promoted("fixed", "corrected"), promoted("broken", "still bad")],
  };
  const scores = {
    listScoresByTraces: async () => [],
    listScoresByRun: async (_: unknown, runId: string) => (runId === "latest" ? [item("corrected", true), item("still bad", false)] : [item("corrected", false), item("still bad", true)]),
  };
  return new FailureFunnelService(
    traces as unknown as TraceRepository,
    scores as unknown as ScoreRepository,
    { listForTraces: async () => [] } as unknown as UserFeedbackRepository,
    annotations as unknown as AnnotationService,
    identity as never,
    () => NOW,
  );
}

describe("FailureFunnelService", () => {
  it("places each failure at its furthest step, using the latest evaluation", async () => {
    const result = await build().get(SCOPE, {});
    expect(result.items.map((i) => [i.traceId, i.stage])).toEqual([["new", "failed"], ["seen", "reviewed"], ["saved", "in_dataset"], ["fixed", "fixed"], ["broken", "in_dataset"]]);
    expect(result.counts).toEqual({ failed: 5, reviewed: 4, in_dataset: 3, fixed: 1 });
    expect(result).toMatchObject({ scanned: 6, truncated: false });
  });

  it("recognises the same input whatever the key order", () => {
    expect(inputKey({ a: 1, b: { c: 2, d: 3 } })).toBe(inputKey({ b: { d: 3, c: 2 }, a: 1 }));
  });
});
