/** Copia de la conversación que guarda un item de cola (ADR-084): solo lo que dijeron el usuario y el agente. */
import { extractTraceContent, type TraceContent } from "@/domain/dataset-promotion";
import type { Span } from "@/domain/span";
import { lastOf, parseMessages } from "@/domain/transcript";

export interface ConversationMessage {
  role: "user" | "assistant";
  text: string;
}

export interface QueueConversation {
  messages: ConversationMessage[];
}

const raw = (value: unknown): string | null => (value === null || value === undefined ? null : typeof value === "string" ? value : JSON.stringify(value));

/** `unknown` es texto suelto (sin rol): toma el del lado del que viene. Sistema y herramientas no se copian. */
function spoken(value: unknown, side: ConversationMessage["role"]): ConversationMessage[] {
  return parseMessages(raw(value)).flatMap((m) => {
    const role = m.role === "unknown" ? side : m.role;
    return (role === "user" || role === "assistant") && m.text ? [{ role, text: m.text }] : [];
  });
}

const endOf = (s: Span) => s.startTimeUs + s.durationMs * 1000;

/** El span raíz si registra mensajes; si no, la última llamada al modelo, que ya lleva el historial. */
export function conversationOf(spans: Span[]): QueueConversation {
  const chats = spans.filter((s) => s.attributes["gen_ai.input.messages"]);
  const chat = chats.find((s) => !s.parentSpanId) ?? [...chats].sort((a, b) => endOf(b) - endOf(a))[0];
  if (chat) return { messages: [...spoken(chat.attributes["gen_ai.input.messages"], "user"), ...spoken(chat.attributes["gen_ai.output.messages"], "assistant")] };
  const content = extractTraceContent(spans);
  return { messages: content ? [...spoken(content.input, "user"), ...spoken(content.output, "assistant")] : [] };
}

export const questionOf = (conversation: QueueConversation): string | null => lastOf(conversation.messages, "user");

/** Para promover a dataset una traza que ya caducó: la última pregunta con su historial, y la respuesta. */
export function contentOfCopy(conversation: QueueConversation): TraceContent | null {
  const lastUser = conversation.messages.map((m) => m.role).lastIndexOf("user");
  if (lastUser < 0) return null;
  const input = conversation.messages.slice(0, lastUser + 1).map((m) => ({ role: m.role, content: m.text }));
  return { input, output: lastOf(conversation.messages.slice(lastUser + 1), "assistant") };
}
