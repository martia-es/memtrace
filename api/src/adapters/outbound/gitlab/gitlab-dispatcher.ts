import type { CiDispatcher, CiRepo, DispatchInput, DispatchResult } from "@/application/ports/ci-dispatcher";
import { parseGitlabRepo } from "@/domain/deploy";
import { AssistantUpstreamError, CiUnavailableError } from "@/domain/errors";
import type { CheckPayload } from "@/domain/pr-gate";

type Fetch = typeof fetch;
const BASE = "https://gitlab.com/api/v4";

/**
 * Dispara pipelines de gitlab.com (ADR-064) con el token de cada agente. El pipeline recibe las variables `SHA`,
 * `ENVIRONMENT` y `DEPLOY_ID`; el check de evaluación se publica como estado del commit.
 */
export class GitlabDispatcher implements CiDispatcher {
  constructor(
    private readonly token: (experimentId: string, repoUrl: string) => Promise<string>,
    private readonly http: Fetch = fetch,
    private readonly timeoutMs = 10_000,
  ) {}

  async resolveRef(repo: CiRepo, ref: string): Promise<string> {
    const found = await this.call<{ id?: string }>(repo, `/repository/commits/${encodeURIComponent(ref)}`, "GET");
    if (!found?.id || !/^[0-9a-f]{40,64}$/i.test(found.id)) throw new AssistantUpstreamError(`GitLab did not return a commit for "${ref}"`);
    return found.id.toLowerCase();
  }

  async dispatch(repo: CiRepo, input: DispatchInput): Promise<DispatchResult> {
    const created = await this.call<{ id?: number; web_url?: string }>(repo, "/pipeline", "POST", {
      ref: input.ref,
      variables: [
        { key: "SHA", value: input.sha },
        { key: "ENVIRONMENT", value: input.environment },
        { key: "DEPLOY_ID", value: input.marker },
      ],
    });
    if (!created?.id) throw new AssistantUpstreamError("GitLab did not return a pipeline");
    return { runId: String(created.id), runUrl: created.web_url ?? null };
  }

  async publishCheck(repo: CiRepo, check: CheckPayload): Promise<void> {
    const state = check.status === "in_progress" ? "running" : check.conclusion === "success" ? "success" : "failed";
    try {
      await this.call(repo, `/statuses/${encodeURIComponent(check.sha)}`, "POST", {
        state,
        name: check.name,
        description: check.title.slice(0, 255),
        ...(check.detailsUrl ? { target_url: check.detailsUrl } : {}),
      });
    } catch (error) {
      // GitLab rechaza repetir el estado que el commit ya tiene: el check ya dice lo que había que decir
      if (!(error instanceof AssistantUpstreamError && error.message.includes("Cannot transition status"))) throw error;
    }
  }

  private async call<T>(repo: CiRepo, path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
    const project = parseGitlabRepo(repo.url);
    if (!project) throw new CiUnavailableError("The repository URL must look like https://gitlab.com/group/name");
    const token = await this.token(repo.experimentId, repo.url);
    let response: Response;
    try {
      response = await this.http(`${BASE}/projects/${encodeURIComponent(project)}${path}`, {
        method,
        headers: { "PRIVATE-TOKEN": token, "User-Agent": "memtrace", ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new AssistantUpstreamError(`Could not reach GitLab: ${error instanceof Error ? error.message : "network error"}`);
    }
    if (response.status === 401) throw new CiUnavailableError("GitLab rejected the access token: it may have expired or been revoked");
    if (!response.ok) {
      const detail = await response.text().then((t) => t.slice(0, 200), () => "");
      throw new AssistantUpstreamError(`GitLab answered ${response.status}${detail ? `: ${detail}` : ""}`);
    }
    return (await response.json()) as T;
  }
}
