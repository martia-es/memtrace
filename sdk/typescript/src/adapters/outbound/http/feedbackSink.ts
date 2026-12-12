import type { FeedbackSink } from "../../../ports/outbound/feedback.js";
import { HttpClient, type HttpOptions } from "./client.js";

export class HttpFeedbackSink implements FeedbackSink {
  private readonly http: HttpClient;

  constructor(options: HttpOptions = {}) {
    this.http = new HttpClient(options);
  }

  async post(traceId: string, vote: Record<string, unknown>): Promise<void> {
    await this.http.request("POST", `/traces/${traceId}/feedback`, { json: vote });
  }

  async delete(traceId: string, filter: { endUserId?: string; spanId?: string }): Promise<void> {
    await this.http.request("DELETE", `/traces/${traceId}/feedback`, { query: { endUserId: filter.endUserId, spanId: filter.spanId } });
  }
}
