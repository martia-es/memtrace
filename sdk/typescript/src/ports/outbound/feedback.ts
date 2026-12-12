/** Where end-user votes go (ADR-062). */
export interface FeedbackSink {
  post(traceId: string, vote: Record<string, unknown>): Promise<void>;
  delete(traceId: string, filter: { endUserId?: string; spanId?: string }): Promise<void>;
}
