import type { LessonContentDto, LessonDetailDto, LessonEffectDto, LessonDraftResponse, LessonStatusDto, LessonSummaryDto, LessonTestCaseDto, LessonTestResponse } from "@contract";
import type { LessonApi, NewLessonInput } from "@/application/lesson-api";
import { ApiError } from "@/application/trace-api";

type Fetch = typeof fetch;
const e = encodeURIComponent;

/** Adapter HTTP del puerto LessonApi contra `/api/v1`. */
export class HttpLessonApi implements LessonApi {
  constructor(
    private readonly baseUrl = "/api/v1",
    private readonly fetchFn: Fetch = (...args) => fetch(...args),
  ) {}

  private base(experimentId: string): string {
    return `/experiments/${e(experimentId)}/lessons`;
  }

  async list(experimentId: string, signal?: AbortSignal): Promise<LessonSummaryDto[]> {
    return (await this.request<{ items: LessonSummaryDto[] }>("GET", this.base(experimentId), undefined, signal)).items;
  }
  async effects(experimentId: string, signal?: AbortSignal): Promise<LessonEffectDto[]> {
    return (await this.request<{ items: LessonEffectDto[] }>("GET", `${this.base(experimentId)}/effects`, undefined, signal)).items;
  }
  async testCases(experimentId: string, lessonId: string, signal?: AbortSignal): Promise<LessonTestCaseDto[]> {
    return (await this.request<{ items: LessonTestCaseDto[] }>("GET", `${this.base(experimentId)}/${e(lessonId)}/test-cases`, undefined, signal)).items;
  }
  test(experimentId: string, lessonId: string, input: { deploymentId: string; traceId: string }): Promise<LessonTestResponse> {
    return this.request("POST", `${this.base(experimentId)}/${e(lessonId)}/test`, input);
  }
  get(experimentId: string, lessonId: string, signal?: AbortSignal): Promise<LessonDetailDto> {
    return this.request("GET", `${this.base(experimentId)}/${e(lessonId)}`, undefined, signal);
  }
  draft(experimentId: string, input: { findingId: string; from: string; to: string }): Promise<LessonDraftResponse> {
    return this.request("POST", `${this.base(experimentId)}/draft`, { findingId: input.findingId, from: input.from, to: input.to });
  }
  propose(experimentId: string, input: NewLessonInput): Promise<LessonSummaryDto> {
    return this.request("POST", this.base(experimentId), input);
  }
  edit(experimentId: string, lessonId: string, content: LessonContentDto): Promise<LessonSummaryDto> {
    return this.request("POST", `${this.base(experimentId)}/${e(lessonId)}/versions`, content);
  }
  async transition(experimentId: string, lessonId: string, to: LessonStatusDto): Promise<void> {
    await this.request("POST", `${this.base(experimentId)}/${e(lessonId)}/transition`, { to });
  }
  async activate(experimentId: string, lessonId: string, environment: string): Promise<void> {
    await this.request("PUT", `${this.base(experimentId)}/${e(lessonId)}/activations/${e(environment)}`);
  }
  async deactivate(experimentId: string, lessonId: string, environment: string): Promise<void> {
    await this.request("DELETE", `${this.base(experimentId)}/${e(lessonId)}/activations/${e(environment)}`);
  }

  private async request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}${path}`, {
        method,
        signal,
        headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError(0, "Network error", error instanceof Error ? error.message : undefined);
    }
    if (!response.ok) {
      const problem = (await response.json().catch(() => ({}))) as { title?: string; detail?: string; errors?: Record<string, string> };
      throw new ApiError(response.status, problem.title ?? response.statusText, problem.detail, problem.errors);
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
}
