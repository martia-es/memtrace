import type { SpanNodeDto, TraceDetailResponse } from "@contract";
import { conversationSteps, type ConversationStep } from "./conversation-steps";
import { conversationTurns, type Turn } from "./review-thread";
import { traceThread } from "./trace-thread";
import { firstErrorNode } from "./waterfall";

/**
 * Panel de conversación (drawer): qué vistas ofrece según cuántos threads tiene lo que se abre
 * (un thread = una traza de la conversación) y qué permisos tiene la persona.
 */
export type DrawerView = "technical" | "business";

export interface DrawerModeInput {
  threadCount: number;
  canTechnical: boolean;
  /** lo pedido en la URL (`?view=`); si no es válido se ignora */
  view?: string | null;
}

export interface DrawerMode {
  views: DrawerView[];
  view: DrawerView;
  multi: boolean;
}

export function drawerMode(input: DrawerModeInput): DrawerMode {
  const views: DrawerView[] = input.canTechnical ? ["technical", "business"] : ["business"];
  const view = (views as string[]).includes(input.view ?? "") ? (input.view as DrawerView) : views[0]!;
  const multi = input.threadCount > 1;
  return { views, view, multi };
}

/** Turno que queda abierto al entrar (el resto, comprimidos): el primero con error y, si no hay, el último. */
export function defaultOpenTurn(turns: TraceDetailResponse[]): TraceDetailResponse | null {
  return turns.find((turn) => firstErrorNode(turn.roots)) ?? turns.at(-1) ?? null;
}

/** Span que se enseña al abrir la vista técnica: el primero con error y, si no hay, la raíz del turno abierto. */
export function defaultSelection(turns: TraceDetailResponse[]): { traceId: string; spanId: string } | null {
  const turn = defaultOpenTurn(turns);
  if (!turn) return null;
  const failed = firstErrorNode(turn.roots);
  const root = turn.roots.find((r) => !r.orphan) ?? turn.roots[0];
  const span = failed ?? root;
  return span ? { traceId: turn.traceId, spanId: span.spanId } : null;
}

export const rootSpan = (turn: TraceDetailResponse): SpanNodeDto | null => turn.roots.find((r) => !r.orphan) ?? turn.roots[0] ?? null;

/** Algunos modelos escriben la llamada a la herramienta como texto: en Negocio no se enseña (el dato no se toca). */
export const stripToolMarkup = (text: string): string => text.replace(/<tool_call>[\s\S]*?(<\/tool_call>|$)/g, "").trim();

/** Primer mensaje de la persona: es el título de la conversación en Negocio. */
export function businessTitle(turns: TraceDetailResponse[]): string | null {
  const first = turns[0] ? businessThread(turns[0].roots).turns.find((t) => t.kind === "user") : undefined;
  return first?.kind === "user" ? first.text : null;
}

/**
 * La conversación de un thread para quien lee en negocio: lo que se dijeron y cómo se construyó la respuesta
 * (guardrails, pasajes, herramientas); las líneas de herramienta que ya cuentan esos pasos se quitan.
 */
export function businessThread(roots: SpanNodeDto[]): { turns: Turn[]; steps: ConversationStep[] } {
  const all = conversationTurns(traceThread(roots)).flatMap((turn): Turn[] => {
    if (turn.kind !== "answer" && turn.kind !== "message") return [turn];
    const text = stripToolMarkup(turn.text);
    return text ? [{ kind: turn.kind, text }] : [];
  });
  const steps = conversationSteps(roots);
  if (!steps.length) return { turns: all, steps };
  const lastUser = all.map((t) => t.kind).lastIndexOf("user");
  return { turns: all.filter((t, i) => i <= lastUser || (t.kind !== "action" && t.kind !== "data")), steps };
}
