import type { LevelChangePreview } from "./retention";

export class ValidationError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

export class SandboxNotFoundError extends Error {
  constructor(readonly sandboxId: string) {
    super(`Sandbox ${sandboxId} not found`);
    this.name = "SandboxNotFoundError";
  }
}

export class ConversationNotFoundError extends Error {
  constructor(readonly conversationId: string) {
    super(`Conversation ${conversationId} not found`);
    this.name = "ConversationNotFoundError";
  }
}

export class TraceNotFoundError extends Error {
  constructor(readonly traceId: string) {
    super(`Trace ${traceId} not found`);
    this.name = "TraceNotFoundError";
  }
}

/** La config pedida no existe en ese experimento (ADR-036). */
export class ScoreConfigNotFoundError extends Error {
  constructor(readonly configId: string) {
    super(`Score config ${configId} not found`);
    this.name = "ScoreConfigNotFoundError";
  }
}

/** Cambio que violaría una invariante de las score configs (tipo inmutable, solo ampliar, nombre ocupado...). HTTP 409. */
export class ScoreConfigInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScoreConfigInvariantError";
  }
}

/** La config no tiene una forma válida para su `dataType` (rango invertido, categorías duplicadas...). HTTP 422. */
export class ScoreConfigShapeError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ScoreConfigShapeError";
  }
}

/** El valor de una anotación no encaja con la score config (fuera de rango, no booleano, categoría desconocida). HTTP 422 (ADR-037). */
export class AnnotationValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnnotationValueError";
  }
}

/** El span indicado no pertenece a la traza que se quiere anotar. */
export class SpanNotFoundError extends Error {
  constructor(readonly spanId: string) {
    super(`Span ${spanId} not found in this trace`);
    this.name = "SpanNotFoundError";
  }
}

/** Quien intenta retirar una anotación ajena no es admin del experimento. */
export class AnnotationForbiddenError extends Error {
  constructor(message = "Only the author or an experiment admin can retract this annotation") {
    super(message);
    this.name = "AnnotationForbiddenError";
  }
}

/** La cola (o uno de sus items) no existe en ese experimento (ADR-039). HTTP 404. */
export class AnnotationQueueNotFoundError extends Error {
  constructor(readonly queueId: string, readonly itemId?: string) {
    super(itemId ? `Item ${itemId} not found in annotation queue ${queueId}` : `Annotation queue ${queueId} not found`);
    this.name = "AnnotationQueueNotFoundError";
  }
}

/** Operación incompatible con el estado de la cola (archivada, nombre ocupado, quitar config de una cola iniciada, sin claim...). HTTP 409. */
export class AnnotationQueueInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnnotationQueueInvariantError";
  }
}

/** El usuario no está en la lista de revisores de la cola (ADR-046). HTTP 403. */
export class AnnotationQueueReviewerError extends Error {
  constructor(readonly queueId: string) {
    super("You are not one of the reviewers assigned to this annotation queue");
    this.name = "AnnotationQueueReviewerError";
  }
}

/** El run pedido no existe en ese experimento (ADR-040). HTTP 404. */
export class DatasetRunNotFoundError extends Error {
  constructor(readonly datasetRunId: string) {
    super(`Dataset run ${datasetRunId} not found`);
    this.name = "DatasetRunNotFoundError";
  }
}

/**
 * Bajar el plazo de un nivel borra datos en la próxima purga (ADR-102): hay que confirmarlo. Lleva lo que se perdería para que
 * la pantalla lo enseñe. Sale como 409.
 */
export class RetentionConfirmationRequiredError extends Error {
  constructor(readonly preview: LevelChangePreview) {
    super("Lowering this retention deletes traces at the next purge: confirm it");
    this.name = "RetentionConfirmationRequiredError";
  }
}

/** El asistente (o el despliegue, la conexión, el acceso) pedido no existe en ese experimento (ADR-053). */
export class AssistantNotFoundError extends Error {
  constructor(readonly what: string) {
    super(`${what} not found`);
    this.name = "AssistantNotFoundError";
  }
}

/** Operación que rompe una regla del registro de asistentes: ya está registrado, entorno repetido, entorno de otra organización… (ADR-053). */
export class AssistantInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssistantInvariantError";
  }
}

/** Quien pide el cambio no puede hacerlo (p. ej. bajar el nivel de riesgo de un agente, ADR-102). Sale como 403. */
export class AssistantForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssistantForbiddenError";
  }
}

/** El asistente no respondió al chat de forma válida (caído, timeout, respuesta que no encaja con su contrato). Sale como 502 (ADR-055). */
export class AssistantUpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssistantUpstreamError";
  }
}

/** El prompt (o la versión, o el tag) pedido no existe en esa organización (ADR-067). HTTP 404. */
export class PromptNotFoundError extends Error {
  constructor(readonly what: string) {
    super(`${what} not found`);
    this.name = "PromptNotFoundError";
  }
}

/** Operación que rompe una regla del registro de prompts: nombre ocupado, prompt archivado, agente de otra organización… (ADR-067). HTTP 409. */
export class PromptInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PromptInvariantError";
  }
}

/** El tag es de entorno (dev/pre/pro…) y quien lo mueve no tiene `prompt:promote` (ADR-067). HTTP 403. */
export class PromptPromoteForbiddenError extends Error {
  constructor(readonly tag: string) {
    super(`Moving the environment tag "${tag}" requires the prompt:promote permission`);
    this.name = "PromptPromoteForbiddenError";
  }
}

/** El gate de promoción (ADR-070) no deja mover el tag a esa versión. Lleva el veredicto para mostrar por qué. HTTP 409. */
export class PromptGateBlockedError extends Error {
  constructor(
    message: string,
    readonly gate: unknown,
  ) {
    super(message);
    this.name = "PromptGateBlockedError";
  }
}

/**
 * La acción (publicar una versión, mover el tag de un entorno) exige aprobación y no hay una solicitud aprobada (ADR-076).
 * Lleva qué regla aplica para que la pantalla ofrezca abrir la solicitud. HTTP 409.
 */
export class ApprovalRequiredError extends Error {
  constructor(
    message: string,
    readonly approval: { action: "publish" | "promote"; stage: string },
  ) {
    super(message);
    this.name = "ApprovalRequiredError";
  }
}

/** La persona no puede decidir esta solicitud: es quien la pidió o no tiene el perfil ni el permiso de aprobar (ADR-076). HTTP 403. */
export class ApprovalNotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApprovalNotAllowedError";
  }
}

/** El voto de feedback de usuario final no es válido (ADR-062). HTTP 422. */
export class UserFeedbackValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFeedbackValueError";
  }
}

/** El gate de despliegue (ADR-064) no deja desplegar este commit. Lleva el veredicto para mostrar por qué. */
export class DeployBlockedError extends Error {
  constructor(
    message: string,
    readonly gate: unknown,
  ) {
    super(message);
    this.name = "DeployBlockedError";
  }
}

/** El proveedor de CI no está configurado en esta instalación (falta la GitHub App) o no está soportado todavía. */
export class CiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CiUnavailableError";
  }
}

/** La organización o el experimento de un plazo de retención no existe (ADR-084). */
export class RetentionTargetNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RetentionTargetNotFoundError";
  }
}

/** La exportación pedida tiene demasiadas filas: hay que acotar el rango (ADR-084). */
export class ExportTooLargeError extends Error {
  constructor(
    readonly rows: number,
    readonly maxRows: number,
  ) {
    super(`This export has ${rows} rows; the limit is ${maxRows}. Choose a shorter range.`);
    this.name = "ExportTooLargeError";
  }
}

/** La regla de alerta o el presupuesto que se busca no existe en ese experimento (ADR-086). */
export class AlertNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AlertNotFoundError";
  }
}

/** La relación partner o el grant no existe (o no es de esta organización). HTTP 404. */
export class PartnershipNotFoundError extends Error {
  constructor(what = "Partnership") {
    super(`${what} not found`);
    this.name = "PartnershipNotFoundError";
  }
}

/** La operación rompe una regla de la relación partner (ADR-091). HTTP 409. */
export class PartnershipInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PartnershipInvariantError";
  }
}

/** La lección no existe en ese experimento (ADR-104). HTTP 404. */
export class LessonNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LessonNotFoundError";
  }
}

/** La operación rompe una regla de las lecciones: transición no permitida, huella repetida, activar sin aprobar (ADR-104). HTTP 409. */
export class LessonInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LessonInvariantError";
  }
}

/** La persona no tiene el permiso que exige esta transición de la lección (ADR-104). HTTP 403. */
export class LessonForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LessonForbiddenError";
  }
}

/** Ya hay un dataset o una carpeta con ese nombre en el experimento (se responde 409). */
export class DatasetNameTakenError extends Error {
  constructor(readonly kind: "dataset" | "folder", readonly name: string) {
    super(`A ${kind} named “${name}” already exists in this experiment`);
    this.name = "DatasetNameTakenError";
  }
}

/** La carpeta o el dataset indicado no existe en este experimento (se responde 404). */
export class DatasetFolderNotFoundError extends Error {
  constructor() {
    super("Folder not found");
    this.name = "DatasetFolderNotFoundError";
  }
}

/** La organización no tiene configurado el modelo de IA (ADR-111). */
export class LlmNotConfiguredError extends Error {
  constructor() {
    super("No AI model configured: an organization admin must set it in the organization settings");
    this.name = "LlmNotConfiguredError";
  }
}

/** El modelo de IA no contestó algo utilizable (ADR-111). */
export class LlmUpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmUpstreamError";
  }
}

/** El incidente no existe o la persona no puede ver su agente. HTTP 404. */
export class IncidentNotFoundError extends Error {
  constructor() {
    super("Incident not found");
    this.name = "IncidentNotFoundError";
  }
}

/** La persona puede ver el agente pero no gestionar sus incidentes. HTTP 403. */
export class IncidentForbiddenError extends Error {
  constructor(permission: string) {
    super(`Missing permission: ${permission}`);
    this.name = "IncidentForbiddenError";
  }
}
