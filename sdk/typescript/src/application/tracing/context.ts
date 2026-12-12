/** The step, conversation and end user of the code being run, carried across async continuations. */
import { AsyncLocalStorage } from "node:async_hooks";
import type { SpanHandle } from "../../ports/outbound/tracing.js";

export interface Store {
  span?: SpanHandle;
  sessionId?: string;
  userId?: string;
}

export const storage = new AsyncLocalStorage<Store>();

/** Groups the spans created in `fn` under one conversation (`gen_ai.conversation.id`). */
export function session<T>(sessionId: string, fn: () => T): T {
  return storage.run({ ...storage.getStore(), sessionId }, fn);
}

/** Attributes the spans created in `fn` to one end user (`enduser.id`), to see cost per user. */
export function user<T>(userId: string, fn: () => T): T {
  return storage.run({ ...storage.getStore(), userId }, fn);
}

export function currentUserId(): string | undefined {
  return storage.getStore()?.userId;
}

export function currentSessionId(): string | undefined {
  return storage.getStore()?.sessionId;
}
