import { ratingValue, type Rating } from "../../../domain/feedback.js";
import type { FeedbackSink } from "../../../ports/outbound/feedback.js";
import type { HttpOptions } from "../../outbound/http/client.js";
import { HttpFeedbackSink } from "../../outbound/http/feedbackSink.js";

export interface FeedbackOptions extends HttpOptions {
  comment?: string;
  spanId?: string;
  /** A pseudonym you choose: the same person voting again on the same answer replaces their vote. */
  endUserId?: string;
  /** Your own message id, kept as metadata. */
  externalMessageId?: string;
  /** Where the vote goes instead of MemTrace's API, e.g. `new NoopFeedbackSink()`. */
  sink?: FeedbackSink;
}

/** Records (or changes) an end user's vote on the answer of `traceId` (ADR-062). Rejects if MemTrace refuses it. */
export async function feedback(traceId: string, rating: Rating, options: FeedbackOptions = {}): Promise<void> {
  const body: Record<string, unknown> = { rating: ratingValue(rating) };
  const optional = { comment: options.comment, spanId: options.spanId, endUserId: options.endUserId, externalMessageId: options.externalMessageId };
  for (const [key, v] of Object.entries(optional)) if (v !== undefined) body[key] = v;
  await (options.sink ?? new HttpFeedbackSink(options)).post(traceId, body);
}

/** Withdraws an end user's vote (the one for `endUserId`, or the anonymous one). Idempotent. */
export async function retractFeedback(traceId: string, options: Pick<FeedbackOptions, "spanId" | "endUserId" | "sink"> & HttpOptions = {}): Promise<void> {
  await (options.sink ?? new HttpFeedbackSink(options)).delete(traceId, { endUserId: options.endUserId, spanId: options.spanId });
}
