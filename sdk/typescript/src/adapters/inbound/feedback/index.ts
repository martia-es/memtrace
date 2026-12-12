export type { Rating } from "../../../domain/feedback.js";
export type { FeedbackSink } from "../../../ports/outbound/feedback.js";
export { NoopFeedbackSink } from "../../outbound/noop/feedback.js";
export { feedback, retractFeedback, type FeedbackOptions } from "./votes.js";
