import type { FeedbackSink } from "../../../ports/outbound/feedback.js";

/** Accepts votes and discards them: local runs without MemTrace's API. */
export class NoopFeedbackSink implements FeedbackSink {
  async post(): Promise<void> {}
  async delete(): Promise<void> {}
}
