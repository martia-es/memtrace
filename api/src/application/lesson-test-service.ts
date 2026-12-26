import type { AssistantRegistryService } from "@/application/assistant-registry-service";
import type { ChatClient } from "@/application/ports/chat-client";
import type { LessonOutcomeReader } from "@/application/ports/lesson-effect";
import type { LessonRepository } from "@/application/ports/lesson-repository";
import type { FailedCase, FailedCaseReader, LessonOverrideRepository } from "@/application/ports/lesson-test";
import { hashOverrideToken, newOverrideToken } from "@/application/prompt-service";
import { AssistantNotFoundError, LessonInvariantError, LessonNotFoundError } from "@/domain/errors";
import type { ActiveLesson } from "@/domain/lesson";
import { MAX_PLAYGROUND_MESSAGE, OVERRIDE_TTL_SECONDS, PROMPT_OVERRIDE_HEADER } from "@/domain/prompt";
import type { TenantScope } from "@/domain/tenant";

export const MAX_TEST_CASES = 10;

export interface LessonTestResult {
  reply: string;
  traceId: string | null;
  /** false: el agente respondió sin pedir la regla, así que la respuesta no la lleva */
  applied: boolean;
}

/**
 * Probar una regla sin aprobar en el agente real (ADR-071, ampliación): se repite el primer mensaje de una conversación
 * que salió mal, con un token efímero que hace que `lessons.get()` del agente entregue además esa regla.
 */
export class LessonTestService {
  constructor(
    private readonly lessons: Pick<LessonRepository, "get">,
    private readonly overrides: LessonOverrideRepository,
    private readonly findings: Pick<LessonOutcomeReader, "finding">,
    private readonly episodes: FailedCaseReader,
    private readonly registry: Pick<AssistantRegistryService, "getCard" | "chat">,
    private readonly chat: ChatClient,
  ) {}

  async cases(scope: TenantScope, lessonId: string): Promise<FailedCase[]> {
    const detail = await this.detail(scope, lessonId);
    const findingId = detail.summary.lesson.originMetrics.findingId;
    const finding = typeof findingId === "string" ? await this.findings.finding(scope, findingId) : null;
    const failed = finding ? await this.episodes.failedCases(scope, finding.cause, MAX_TEST_CASES) : [];
    if (failed.length > 0) return failed;
    return this.episodes.casesByTrace(scope, detail.evidence.map((e) => e.traceId).slice(0, MAX_TEST_CASES));
  }

  async run(scope: TenantScope, lessonId: string, userId: string, input: { deploymentId: string; traceId: string }): Promise<LessonTestResult> {
    const detail = await this.detail(scope, lessonId);
    const { status } = detail.summary.lesson;
    if (status === "dismissed" || status === "retired") throw new LessonInvariantError(`A ${status} rule cannot be tried`);
    const found = (await this.cases(scope, lessonId)).find((c) => c.traceId === input.traceId);
    if (!found) throw new LessonNotFoundError("That conversation is not one of the rule's failures");

    const card = await this.registry.getCard(scope.experimentId);
    const deployment = card.deployments.find((d) => d.id === input.deploymentId);
    if (!deployment) throw new AssistantNotFoundError("Deployment");
    if (deployment.environment.isProduction) throw new LessonInvariantError("A rule cannot be tried against production environments");

    const token = newOverrideToken();
    const tokenHash = hashOverrideToken(token);
    await this.overrides.create({ tokenHash, experimentId: scope.experimentId, lessonId, version: detail.summary.current.version, userId, ttlSeconds: OVERRIDE_TTL_SECONDS });
    const answer = await this.registry.chat(scope.experimentId, input.deploymentId, { message: found.question.slice(0, MAX_PLAYGROUND_MESSAGE), sessionId: null, headers: { [PROMPT_OVERRIDE_HEADER]: token } }, this.chat);
    return { reply: answer.reply, traceId: answer.traceId, applied: (await this.overrides.uses(tokenHash)) > 0 };
  }

  /** La regla que concede el token; un token que no vale no cambia nada. */
  async granted(experimentId: string, token: string): Promise<ActiveLesson | null> {
    return this.overrides.consume(hashOverrideToken(token), experimentId);
  }

  private async detail(scope: TenantScope, lessonId: string) {
    const detail = await this.lessons.get(scope.experimentId, lessonId);
    if (!detail) throw new LessonNotFoundError("Lesson not found");
    return detail;
  }
}
