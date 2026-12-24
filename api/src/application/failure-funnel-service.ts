import type { AnnotationService } from "@/application/annotation-service";
import type { IdentityRepository } from "@/application/ports/identity-repository";
import type { ScoreRepository } from "@/application/ports/score-repository";
import type { TraceRepository } from "@/application/ports/trace-repository";
import type { UserFeedbackRepository } from "@/application/ports/user-feedback-repository";
import { countStages, inputKey, itemPassed, stageOf, type FunnelFailure, type FunnelStage } from "@/domain/failure-funnel";
import { isLowScore, reasonsOf, type FailureReason } from "@/domain/prompt-failure";
import type { TenantScope } from "@/domain/tenant";
import { resolveTimeRange } from "@/domain/time-range";

/** Trazas más recientes del periodo que se miran; si se llega al tope, los números son parciales. */
const SCAN_LIMIT = 1000;
/** Ids por consulta a los almacenes de señales (la de scores tiene un tope de filas). */
const BATCH = 200;
/** Runs de cada dataset que se miran buscando la última evaluación de un caso. */
const MAX_RUNS_PER_DATASET = 10;

export interface FailureFunnel {
  scanned: number;
  truncated: boolean;
  counts: Record<FunnelStage, number>;
  items: FunnelFailure[];
}

type Identity = Pick<IdentityRepository, "findPromotedTraces" | "listDatasetRuns" | "listDatasetItems">;

/** Cruza por id de traza los fallos del periodo con las puntuaciones humanas, los datasets y sus evaluaciones (M12). */
export class FailureFunnelService {
  constructor(
    private readonly traces: TraceRepository,
    private readonly scores: ScoreRepository,
    private readonly feedback: UserFeedbackRepository,
    private readonly annotations: AnnotationService,
    private readonly identity: Identity,
    private readonly now: () => number = Date.now,
  ) {}

  async get(scope: TenantScope, input: { from?: Date; to?: Date }): Promise<FailureFunnel> {
    const range = resolveTimeRange(input, this.now());
    const page = await this.traces.listTraces({ ...range, scope, limit: SCAN_LIMIT });
    const ids = page.items.map((t) => t.traceId);

    const lowScore = new Set<string>();
    const disliked = new Set<string>();
    const rated = new Set<string>();
    const humanLow = new Set<string>();
    for (let i = 0; i < ids.length; i += BATCH) {
      const batch = ids.slice(i, i + BATCH);
      const [scores, votes, ratings] = await Promise.all([
        this.scores.listScoresByTraces(scope, batch),
        this.feedback.listForTraces(scope, batch),
        this.annotations.listRatings(scope, { traceIds: batch }),
      ]);
      for (const s of scores) if (isLowScore(s)) lowScore.add(s.traceId);
      for (const v of votes) if (v.rating === -1) disliked.add(v.traceId);
      for (const r of ratings) {
        rated.add(r.id);
        if (r.low) humanLow.add(r.id);
      }
    }

    const failed = page.items.flatMap((t) => {
      const reasons: FailureReason[] = reasonsOf({ error: t.errorCount > 0 || t.status === "error", low_score: lowScore.has(t.traceId), human_low: humanLow.has(t.traceId), user_dislike: disliked.has(t.traceId) });
      return reasons.length ? [{ traceId: t.traceId, startTimeUs: t.startTimeUs, input: t.input, reasons }] : [];
    });

    const datasetsOf = await this.evaluateDatasets(scope, failed.map((f) => f.traceId));
    const items: FunnelFailure[] = failed.map((f) => {
      const found = datasetsOf.get(f.traceId);
      return { ...f, stage: stageOf({ rated: rated.has(f.traceId), datasetIds: found?.datasetIds ?? [], passed: found?.passed ?? new Map() }) };
    });
    return { scanned: ids.length, truncated: ids.length >= SCAN_LIMIT, counts: countStages(items), items };
  }

  /** Para cada traza que está en algún dataset: cuáles y si su caso pasó en la última evaluación de cada uno. */
  private async evaluateDatasets(scope: TenantScope, traceIds: string[]): Promise<Map<string, { datasetIds: string[]; passed: Map<string, boolean> }>> {
    const result = new Map<string, { datasetIds: string[]; passed: Map<string, boolean> }>();
    const locations = await this.identity.findPromotedTraces(scope.experimentId, traceIds);
    const byDataset = new Map<string, Set<string>>();
    for (const l of locations) {
      const entry = result.get(l.traceId) ?? { datasetIds: [], passed: new Map<string, boolean>() };
      if (!entry.datasetIds.includes(l.datasetId)) entry.datasetIds.push(l.datasetId);
      result.set(l.traceId, entry);
      byDataset.set(l.datasetId, (byDataset.get(l.datasetId) ?? new Set()).add(l.traceId));
    }
    for (const [datasetId, traces] of byDataset) {
      for (const [traceId, passed] of await this.latestResults(scope, datasetId, traces)) result.get(traceId)!.passed.set(datasetId, passed);
    }
    return result;
  }

  private async latestResults(scope: TenantScope, datasetId: string, traceIds: Set<string>): Promise<Map<string, boolean>> {
    const runs = (await this.identity.listDatasetRuns(datasetId)).filter((r) => r.status === "completed");
    const results = new Map<string, boolean>();
    if (runs.length === 0) return results;

    // la entrada con la que se evalúa es la del item (puede haberse corregido), no la de la traza de origen
    const pending = new Map<string, string>();
    for (const versionId of new Set(runs.slice(0, MAX_RUNS_PER_DATASET).map((r) => r.datasetVersionId))) {
      for (const item of await this.identity.listDatasetItems(versionId)) {
        const traceId = (item.metadata?.promotedFrom as { traceId?: string } | undefined)?.traceId;
        if (traceId && traceIds.has(traceId) && !pending.has(traceId)) pending.set(traceId, inputKey(item.input));
      }
    }

    // del más reciente al más antiguo; las repeticiones de una misma evaluación cuentan juntas
    const seen = new Set<string>();
    for (const run of runs.slice(0, MAX_RUNS_PER_DATASET)) {
      if (pending.size === 0) break;
      if (seen.has(run.id)) continue;
      const group = run.runGroup ? runs.filter((r) => r.runGroup?.id === run.runGroup?.id) : [run];
      const outcome = new Map<string, boolean>();
      for (const member of group) {
        seen.add(member.id);
        for (const item of await this.scores.listScoresByRun(scope, member.id)) {
          const key = inputKey(item.input);
          outcome.set(key, (outcome.get(key) ?? true) && itemPassed(item));
        }
      }
      for (const [traceId, key] of pending) {
        const passed = outcome.get(key);
        if (passed === undefined) continue;
        results.set(traceId, passed);
        pending.delete(traceId);
      }
    }
    return results;
  }
}
