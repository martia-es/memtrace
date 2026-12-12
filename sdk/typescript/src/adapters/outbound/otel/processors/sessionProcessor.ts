import type { Span, SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { storage } from "../../../../application/tracing/context.js";
import { sc } from "../../../../domain/semconv.js";
import { TRACER_NAME } from "../tracing/spanAdapter.js";

/** Tags spans made by third-party instrumentation with the active `session()` and `user()` ids. */
export class SessionSpanProcessor implements SpanProcessor {
  onStart(span: Span): void {
    const { sessionId, userId } = storage.getStore() ?? {};
    // spans made through this SDK already resolve their own conversation and user ids
    const scope = (span as unknown as { instrumentationScope?: { name: string } }).instrumentationScope;
    if (scope?.name === TRACER_NAME) return;
    if (sessionId) span.setAttribute(sc.GEN_AI_CONVERSATION_ID, sessionId);
    if (userId) span.setAttribute(sc.ENDUSER_ID, userId);
  }
  onEnd(): void {}
  forceFlush(): Promise<void> { return Promise.resolve(); }
  shutdown(): Promise<void> { return Promise.resolve(); }
}
