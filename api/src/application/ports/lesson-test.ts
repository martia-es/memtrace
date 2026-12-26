import type { ActiveLesson } from "@/domain/lesson";
import type { FailureCause } from "@/domain/lesson-effect";
import type { TenantScope } from "@/domain/tenant";

/** Una conversación que salió mal: lo que se pidió y lo que respondió el agente. */
export interface FailedCase {
  traceId: string;
  question: string;
  answer: string;
}

export interface FailedCaseReader {
  /** Las últimas conversaciones que fallaron por esa causa, con la pregunta capturada. */
  failedCases(scope: TenantScope, cause: FailureCause, limit: number): Promise<FailedCase[]>;
  /** Las de estas trazas (las pruebas guardadas con la regla), con la pregunta capturada. */
  casesByTrace(scope: TenantScope, traceIds: string[]): Promise<FailedCase[]>;
}

export interface LessonOverrideRepository {
  create(input: { tokenHash: string; experimentId: string; lessonId: string; version: number; userId: string; ttlSeconds: number }): Promise<void>;
  /** La regla que concede el token a ese agente, y cuenta la presentación; null si no existe, caducó o es de otro. */
  consume(tokenHash: string, experimentId: string): Promise<ActiveLesson | null>;
  uses(tokenHash: string): Promise<number>;
}
