import type { AlertMetricSource } from "@/application/ports/alert-metric-source";
import type { UserFeedbackRepository } from "@/application/ports/user-feedback-repository";
import type { ScoreRepository } from "@/application/ports/score-repository";
import type { SecurityEventRepository } from "@/application/ports/security-event-repository";
import type { UsageRepository, UsageTotals } from "@/application/ports/usage-repository";
import type { IdentityRepository } from "@/application/ports/identity-repository";
import type { TraceQueryService } from "@/application/trace-query-service";
import { USUAL_HISTORY_DAYS, USUAL_MIN_HISTORY_HOURS, isUsageMetric, isUsualRule, timesTheUsual, type AlertRule, type Sample } from "@/domain/alert";
import { matchesTarget, runScore, type RunScore } from "@/domain/alert-evaluation";
import { NOISE_Z, sampleStdDev } from "@/domain/evaluation-noise";
import type { CustomMetricDefinition } from "@/domain/metrics";
import type { TenantScope } from "@/domain/tenant";

type Overview = Awaited<ReturnType<TraceQueryService["getOverview"]>>;
const MIN_MS = 60_000;
const DAY_MS = 86_400_000;

/** Lo que hace falta para medir las reglas de seguridad, de evaluación y de uso; sin esto esas reglas no tienen valor. */
export interface AlertExtraSources {
  security: Pick<SecurityEventRepository, "countInWindow">;
  runs: Pick<IdentityRepository, "listRunsForExperiment">;
  scores: Pick<ScoreRepository, "listScoresByRun">;
  usage?: UsageRepository;
}

/**
 * Agrupa los runs en evaluaciones: un run suelto, o todas las ejecuciones de un run con `repeats`. Las que tienen ejecuciones
 * sin terminar no cuentan. Conserva el orden de entrada (la más reciente primero).
 */
function completeEvaluations<T extends { id: string; runGroup?: { id: string; total: number } | null }>(runs: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const run of runs) {
    const key = run.runGroup?.id ?? run.id;
    groups.set(key, [...(groups.get(key) ?? []), run]);
  }
  return [...groups.values()].filter((g) => g.length >= (g[0]!.runGroup?.total ?? 1));
}

/** Lo que una diferencia entre dos medias debe superar para no ser ruido, como en Compare runs; 0 sin repeticiones. */
function noiseMargin(a: number[], b: number[]): number {
  const measured = [a, b].flatMap((values) => {
    const sigma = sampleStdDev(values);
    return sigma === null ? [] : [{ sigma, df: values.length - 1 }];
  });
  if (measured.length === 0) return 0;
  const sigma = Math.sqrt(measured.reduce((s, m) => s + m.df * m.sigma ** 2, 0) / measured.reduce((s, m) => s + m.df, 0));
  return NOISE_Z * sigma * Math.sqrt(1 / a.length + 1 / b.length);
}

/**
 * Mide las reglas con lo que el dashboard ya calcula (ADR-086): el resumen del Overview para tasa de error, latencia y coste, el
 * resumen de votos para la satisfacción y la consulta de la gráfica guardada para las reglas `custom`. El resumen de un servicio y
 * una ventana se pide una sola vez por pasada aunque varias reglas lo necesiten.
 */
export class TraceAlertMetricSource implements AlertMetricSource {
  private overviews = new Map<string, Promise<Overview>>();

  constructor(
    private readonly traces: Pick<TraceQueryService, "getOverview" | "getCustomMetric">,
    private readonly feedback: Pick<UserFeedbackRepository, "summarize">,
    /** la definición de una gráfica guardada, o null si ya no existe */
    private readonly customDefinition: (experimentId: string, metricId: string) => Promise<Record<string, unknown> | null>,
    private readonly extra?: AlertExtraSources,
  ) {}

  reset(): void {
    this.overviews = new Map();
  }

  private overview(scope: TenantScope, from: Date, to: Date): Promise<Overview> {
    const key = `${scope.experimentId}|${from.getTime()}|${to.getTime()}`;
    let found = this.overviews.get(key);
    if (!found) {
      found = this.traces.getOverview({ scope, from, to });
      this.overviews.set(key, found);
    }
    return found;
  }

  /** Runs completados de un experimento, el más reciente primero, que cumplen el `target` de la regla. */
  private async matchingRuns(experimentId: string, target: string) {
    const runs = await this.extra!.runs.listRunsForExperiment(experimentId);
    return runs
      .filter((r) => r.status === "completed" && matchesTarget(r, target))
      .map((r) => ({ ...r, createdMs: new Date(r.createdAt).getTime() }))
      .sort((a, b) => b.createdMs - a.createdMs);
  }

  private async measureEvaluation(rule: AlertRule, scope: TenantScope, now: Date): Promise<Sample> {
    const target = rule.params.target ?? "";
    const runs = await this.matchingRuns(rule.experimentId, target);
    if (rule.metric === "eval_stale") return { value: runs[0] ? (now.getTime() - runs[0].createdMs) / DAY_MS : null, samples: 0 };

    const evaluations = completeEvaluations(runs);
    const latest = evaluations[0];
    if (!latest) return { value: null, samples: 0 };
    const score = rule.params.score ?? "";
    const latestScore = await this.evaluationScore(scope, latest, score);
    if (rule.params.mode !== "drop") return { value: latestScore.value, samples: latestScore.evaluated };

    // caída: contra la evaluación anterior del mismo dataset y la misma versión del dataset
    const { datasetId, versionMajor, versionMinor } = latest[0]!;
    const previous = evaluations.slice(1).find(([r]) => r!.datasetId === datasetId && r!.versionMajor === versionMajor && r!.versionMinor === versionMinor);
    if (!previous || latestScore.value === null) return { value: null, samples: 0 };
    const previousScore = await this.evaluationScore(scope, previous, score);
    if (previousScore.value === null) return { value: null, samples: 0 };
    const drop = previousScore.value - latestScore.value;
    // una caída dentro del ruido medido con `repeats` (ADR-097) no es una caída
    const margin = noiseMargin(previousScore.values, latestScore.values);
    return { value: drop > 0 && drop <= margin ? 0 : drop, samples: Math.min(latestScore.evaluated, previousScore.evaluated) };
  }

  /** Puntuación de una evaluación: la media de sus ejecuciones; `evaluated` es el de la que menos items tiene. */
  private async evaluationScore(scope: TenantScope, executions: Array<{ id: string }>, score: string): Promise<RunScore & { values: number[] }> {
    const scores = await Promise.all(executions.map(async (e) => runScore(await this.extra!.scores.listScoresByRun(scope, e.id), score)));
    const values = scores.flatMap((s) => (s.value === null ? [] : [s.value]));
    return {
      value: values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null,
      evaluated: Math.min(...scores.map((s) => s.evaluated)),
      values,
    };
  }

  /** El valor de una métrica de uso en un rango. */
  private static usageValue(metric: AlertRule["metric"], usage: UsageTotals): number {
    if (metric === "cost") return usage.costUsd;
    if (metric === "tokens") return usage.tokens;
    if (metric === "model_calls") return usage.modelCalls;
    if (metric === "requests") return usage.requests;
    return usage.maxCallsPerRequest;
  }

  /**
   * Uso de la ventana; con `compare: usual`, cuántas veces lo normal. Lo normal es la media por ventana de los días anteriores
   * (para «llamadas en una petición», la media de llamadas por petición).
   */
  private async measureUsage(rule: AlertRule, scope: TenantScope, fromMs: number, toMs: number): Promise<Sample> {
    const usage = this.extra!.usage!;
    const current = TraceAlertMetricSource.usageValue(rule.metric, await usage.getUsage({ scope, fromMs, toMs }));
    if (!isUsualRule(rule)) return { value: current, samples: 0 };

    const historyFrom = fromMs - USUAL_HISTORY_DAYS * DAY_MS;
    const history = await usage.getUsage({ scope, fromMs: historyFrom, toMs: fromMs });
    const covered = history.firstMs === null ? 0 : fromMs - Math.max(history.firstMs, historyFrom);
    if (covered < USUAL_MIN_HISTORY_HOURS * 60 * MIN_MS) return { value: null, samples: 0 };
    const usual =
      rule.metric === "max_calls_per_request"
        ? history.requests > 0 ? history.modelCalls / history.requests : 0
        : TraceAlertMetricSource.usageValue(rule.metric, history) / (covered / (toMs - fromMs));
    return { value: timesTheUsual(current, usual, rule.params.floor ?? 0, rule.threshold), samples: 0 };
  }

  async measure(rule: AlertRule, scope: TenantScope, now: Date): Promise<Sample> {
    if ((rule.metric === "eval_score" || rule.metric === "eval_stale") && this.extra) return this.measureEvaluation(rule, scope, now);
    if ((rule.metric === "security_detections" || rule.metric === "security_blocked") && this.extra) {
      const toMs = Math.floor(now.getTime() / MIN_MS) * MIN_MS;
      const count = await this.extra.security.countInWindow({
        scope, fromMs: toMs - rule.windowMinutes * MIN_MS, toMs, detector: rule.params.detector ?? null, severity: rule.params.severity ?? null, blockedOnly: rule.metric === "security_blocked",
      });
      return { value: count, samples: 0 };
    }

    // las ventanas se alinean al minuto para que reglas con la misma ventana compartan una consulta
    const to = new Date(Math.floor(now.getTime() / MIN_MS) * MIN_MS);
    const from = new Date(to.getTime() - rule.windowMinutes * MIN_MS);

    // el coste con límite fijo sigue saliendo del resumen del Overview, como el presupuesto
    if (isUsageMetric(rule.metric) && this.extra?.usage && (rule.metric !== "cost" || isUsualRule(rule))) {
      return this.measureUsage(rule, scope, from.getTime(), to.getTime());
    }

    switch (rule.metric) {
      case "error_rate": {
        const { totals } = await this.overview(scope, from, to);
        return { value: totals.traces > 0 ? totals.errorRate * 100 : null, samples: totals.traces };
      }
      case "latency_p95": {
        const { totals, latencyMs } = await this.overview(scope, from, to);
        return { value: totals.traces > 0 ? latencyMs.p95 : null, samples: totals.traces };
      }
      case "cost": {
        if (isUsualRule(rule)) return { value: null, samples: 0 };
        const { totals } = await this.overview(scope, from, to);
        return { value: totals.costUsd, samples: 0 };
      }
      case "satisfaction": {
        const summary = await this.feedback.summarize(scope, from.getTime(), to.getTime());
        return { value: summary.satisfaction, samples: summary.total };
      }
      case "security_detections":
      case "security_blocked":
      case "eval_score":
      case "eval_stale":
      case "tokens":
      case "model_calls":
      case "requests":
      case "max_calls_per_request":
        return { value: null, samples: 0 }; // sin las fuentes extra no hay de dónde medirlas
      case "custom": {
        if (!rule.customMetricId) return { value: null, samples: 0 }; // la gráfica se borró
        const stored = await this.customDefinition(rule.experimentId, rule.customMetricId);
        if (!stored) return { value: null, samples: 0 };
        const definition = stored as unknown as CustomMetricDefinition;
        // un solo número: sin desglose y como barras, que devuelven un punto por paso
        const result = await this.traces.getCustomMetric({ ...definition, chartType: "bar", groupByAttribute: null, from, to, scope });
        const point = result.points[0];
        // un conteo sin spans es un cero real («ninguna llamada»); cualquier otra métrica sin spans no tiene valor
        if (!point) return { value: definition.metric === "count" ? 0 : null, samples: 0 };
        return { value: point.value, samples: 0 };
      }
    }
  }

  async cost(scope: TenantScope, from: Date, to: Date): Promise<number> {
    if (!(from.getTime() < to.getTime())) return 0;
    const { totals } = await this.traces.getOverview({ scope, from, to });
    return totals.costUsd;
  }
}
