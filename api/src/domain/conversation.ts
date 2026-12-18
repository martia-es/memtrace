import type { PromptRef } from "@/domain/trace";
/** Hechos sueltos con los que el dashboard redacta la frase de cada conversación (sin IA, reglas fijas). */
export interface ConversationStory {
  toolCalls: number;
  /** nombres distintos de las tools llamadas (máx. 5) */
  tools: string[];
  /** tools con alguna llamada fallida (máx. 3) */
  failedTools: string[];
  retrievals: number;
  /** veces que un guardarraíl frenó un mensaje */
  guardrailBlocks: number;
}

/** Una conversación = las trazas (turnos) que comparten `gen_ai.conversation.id` (ADR-012). */
export interface ConversationSummary {
  conversationId: string;
  serviceNames: string[];
  /** inicio del primer span */
  startTimeUs: number;
  /** fin del último turno */
  lastActivityUs: number;
  turnCount: number;
  /** turnos cuyo span raíz falló */
  errorTurns: number;
  /** spans fallidos en cualquier punto de la conversación */
  failedSpans: number;
  totalTokens: number;
  /** suma de las duraciones de los turnos: tiempo trabajando, sin las esperas del usuario */
  activeMs: number;
  /** versiones de prompt del registro que usó algún turno, la más reciente primero */
  prompts: PromptRef[];
  story: ConversationStory;
  /** harness que la generó (`service.name` de los spans con señal de harness); `null` si no es de un harness */
  harness: string | null;
  /** acciones que el harness frenó: comandos sin aislar rechazados y resultados de tarea rechazados */
  permissionsDenied: number;
  /** sandboxes distintos (`container.id`) donde se ejecutó algo */
  sandboxCount: number;
}

/** Lo que el repositorio lee para dar título y coste a una conversación; el precio lo aplica el servicio (ADR-025). */
export interface ConversationUsage {
  /** JSON crudo de los mensajes de entrada del primer LLM de la conversación, `null` si no se capturó contenido */
  firstInput: string | null;
  /** JSON crudo de los mensajes de salida del último LLM de la conversación que respondió; `null` si no hay */
  lastOutput: string | null;
  /** suma del coste fijado en cada llamada al modelo; `null` si ninguna tiene precio */
  costUsd: number | null;
}

/** Resumen listo para mostrar: las cifras del repositorio más un título legible y el coste. */
export interface ConversationListItem extends ConversationSummary {
  /** el primer mensaje del usuario (≤ 120 caracteres); `null` si el agente no capturó contenido */
  title: string | null;
  /** el último mensaje del asistente (≤ 120 caracteres); `null` si no hubo respuesta o no se capturó contenido */
  lastOutput: string | null;
  /** `null` si ningún modelo de la conversación tiene precio conocido */
  costUsd: number | null;
}

/** Posición en el listado de conversaciones (keyset): última actividad dentro del rango + id. */
export interface ConversationCursor {
  lastActivityUs: number;
  conversationId: string;
  /** valor de la cifra por la que se ordena, cuando no es por actividad reciente */
  sortValue?: number;
}
