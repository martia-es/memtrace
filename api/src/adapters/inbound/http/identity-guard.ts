import { RepositoryUnavailableError } from "@/application/errors";
import {
  AnnotationForbiddenError,
  AssistantForbiddenError,
  AssistantInvariantError,
  AssistantUpstreamError,
  CiUnavailableError,
  DeployBlockedError,
  PartnershipInvariantError,
  RetentionConfirmationRequiredError,
  PartnershipNotFoundError,
  PromptGateBlockedError,
  PromptInvariantError,
  PromptNotFoundError,
  PromptPromoteForbiddenError,
  AssistantNotFoundError,
  AnnotationQueueInvariantError,
  AnnotationQueueNotFoundError,
  AnnotationQueueReviewerError,
  AnnotationValueError,
  DatasetRunNotFoundError,
  DatasetFolderNotFoundError,
  DatasetNameTakenError,
  ScoreConfigInvariantError,
  ScoreConfigNotFoundError,
  ScoreConfigShapeError,
  SpanNotFoundError,
  TraceNotFoundError,
  UserFeedbackValueError,
  ValidationError,
  ApprovalNotAllowedError,
  ApprovalRequiredError,
  RetentionTargetNotFoundError,
  ExportTooLargeError,
  AlertNotFoundError,
  IncidentNotFoundError,
  IncidentForbiddenError,
  LessonNotFoundError,
  LessonInvariantError,
  LessonForbiddenError,
  LlmNotConfiguredError,
  LlmUpstreamError,
} from "@/domain/errors";
import { problem } from "./problem";

/** Igual que `guard` en handlers.ts, pero solo para los casos de error que usan las rutas de identidad. */
export async function identityGuard(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof TraceNotFoundError || error instanceof SpanNotFoundError || error instanceof DatasetRunNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof AlertNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof IncidentNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof IncidentForbiddenError) return problem(403, "Forbidden", error.message);
    if (error instanceof DatasetFolderNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof DatasetNameTakenError) return problem(409, "Conflict", error.message);
    if (error instanceof LessonNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof LessonInvariantError) return problem(409, "Conflict", error.message);
    if (error instanceof LessonForbiddenError) return problem(403, "Forbidden", error.message);
    if (error instanceof ExportTooLargeError) return problem(413, "Payload Too Large", error.message);
    if (error instanceof RetentionTargetNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof AnnotationValueError) return problem(422, "Unprocessable Entity", error.message, { value: error.message });
    if (error instanceof UserFeedbackValueError) return problem(422, "Unprocessable Entity", error.message, { rating: error.message });
    if (error instanceof AnnotationForbiddenError) return problem(403, "Forbidden", error.message);
    if (error instanceof RepositoryUnavailableError) return problem(503, "Service Unavailable", error.message);
    if (error instanceof AnnotationQueueNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof AnnotationQueueReviewerError) return problem(403, "Forbidden", error.message);
    if (error instanceof AnnotationQueueInvariantError) return problem(409, "Conflict", error.message);
    if (error instanceof ScoreConfigNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof ScoreConfigInvariantError) return problem(409, "Conflict", error.message);
    if (error instanceof ScoreConfigShapeError) return problem(422, "Unprocessable Entity", error.message, error.fields);
    if (error instanceof PromptNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof PromptInvariantError) return problem(409, "Conflict", error.message);
    if (error instanceof PromptPromoteForbiddenError) return problem(403, "Forbidden", error.message);
    if (error instanceof PartnershipNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof PartnershipInvariantError) return problem(409, "Conflict", error.message);
    if (error instanceof AssistantNotFoundError) return problem(404, "Not Found", error.message);
    if (error instanceof RetentionConfirmationRequiredError) {
      // lo que se perdería viaja en la respuesta para que la pantalla lo enseñe antes de confirmar
      return new Response(JSON.stringify({ type: "about:blank", title: "Conflict", status: 409, detail: error.message, preview: error.preview }), {
        status: 409,
        headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
      });
    }
    if (error instanceof AssistantForbiddenError) return problem(403, "Forbidden", error.message);
    if (error instanceof AssistantInvariantError) return problem(409, "Conflict", error.message);
    if (error instanceof AssistantUpstreamError) return problem(502, "Bad Gateway", error.message);
    if (error instanceof CiUnavailableError) return problem(503, "Service Unavailable", error.message);
    if (error instanceof DeployBlockedError) {
      // el veredicto del gate viaja en la respuesta para que la pantalla explique por qué
      return new Response(JSON.stringify({ type: "about:blank", title: "Conflict", status: 409, detail: error.message, gate: error.gate }), {
        status: 409,
        headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
      });
    }
    if (error instanceof ApprovalRequiredError) {
      // qué regla aplica viaja en la respuesta para que la pantalla ofrezca abrir la solicitud
      return new Response(JSON.stringify({ type: "about:blank", title: "Conflict", status: 409, detail: error.message, approval: error.approval }), {
        status: 409,
        headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
      });
    }
    if (error instanceof ApprovalNotAllowedError) return problem(403, "Forbidden", error.message);
    if (error instanceof PromptGateBlockedError) {
      // el veredicto del gate viaja en la respuesta para que la pantalla explique por qué
      return new Response(JSON.stringify({ type: "about:blank", title: "Conflict", status: 409, detail: error.message, gate: error.gate }), {
        status: 409,
        headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
      });
    }
    if (error instanceof LlmNotConfiguredError) return problem(409, "Conflict", error.message);
    if (error instanceof LlmUpstreamError) return problem(502, "Bad Gateway", error.message);
    if (error instanceof ValidationError) return problem(400, "Bad Request", error.message, error.fields);
    console.error("[memtrace-api] Unhandled identity error:", error);
    return problem(500, "Internal Server Error");
  }
}
