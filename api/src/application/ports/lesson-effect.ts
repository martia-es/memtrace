import type { DailyFailureCount, FailureCause, FailureCount } from "@/domain/lesson-effect";
import type { TenantScope } from "@/domain/tenant";

/** Lo que dicen las trazas (ClickHouse, solo lectura). */
export interface LessonOutcomeReader {
  /** La causa y la tasa del hallazgo en la última pasada de Mem que lo vio; null si ya no está. */
  finding(scope: TenantScope, findingId: string): Promise<{ cause: FailureCause; baseline: FailureCount } | null>;
  /** Conversaciones del entorno en [fromMs, toMs) y cuántas fallaron por esa causa, por día. */
  daily(scope: TenantScope, environment: string, cause: FailureCause, fromMs: number, toMs: number): Promise<DailyFailureCount[]>;
}

/** Una regla activada en un entorno. */
export interface ActiveRule {
  experimentId: string;
  lessonId: string;
  version: number;
  environment: string;
  activatedAt: string;
  /** hallazgo que la originó; null en las escritas a mano */
  findingId: string | null;
}

export interface StoredEffect {
  lessonId: string;
  environment: string;
  version: number;
  activatedAt: string;
  cause: FailureCause;
  before: FailureCount;
  notWorkingAt: string | null;
}

export interface LessonEffectRepository {
  /** Las activaciones de reglas aprobadas; sin `experimentId`, las de todos (para el worker). */
  activeRules(experimentId?: string): Promise<ActiveRule[]>;
  stored(experimentId?: string): Promise<StoredEffect[]>;
  save(effect: StoredEffect): Promise<void>;
}
