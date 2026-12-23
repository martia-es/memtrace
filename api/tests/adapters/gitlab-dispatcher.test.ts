import { describe, expect, it } from "vitest";
import { parsePipelineEvent } from "@/adapters/inbound/http/gitlab-webhook";
import { GitlabDispatcher } from "@/adapters/outbound/gitlab/gitlab-dispatcher";
import { validateRepoConfig } from "@/domain/assistant-registry";
import { parseGitlabRepo, statusFromPipeline } from "@/domain/deploy";
import { AssistantUpstreamError, CiUnavailableError } from "@/domain/errors";

const SHA = "3a08213f9b1c2d4e5f60718293a4b5c6d7e8f901";
const repo = { experimentId: "e1", url: "https://gitlab.com/acme/team/weather", provider: "gitlab" as const, deployWorkflow: null, prGate: true };
const API = "https://gitlab.com/api/v4/projects/acme%2Fteam%2Fweather";

function fake(respond: (path: string) => Response) {
  const calls: Array<{ url: string; token: string | undefined; body: unknown }> = [];
  const http = (async (url: string, init: RequestInit) => {
    calls.push({ url, token: (init.headers as Record<string, string>)["PRIVATE-TOKEN"], body: init.body ? JSON.parse(String(init.body)) : undefined });
    return respond(url.replace(API, ""));
  }) as unknown as typeof fetch;
  const asked: string[] = [];
  const dispatcher = new GitlabDispatcher(async (id, url) => (asked.push(`${id} ${url}`), "glpat-secret"), http);
  return { dispatcher, calls, asked };
}

describe("GitlabDispatcher (ADR-064)", () => {
  it("resolves a branch with the token of that agent and that repository", async () => {
    const { dispatcher, calls, asked } = fake(() => Response.json({ id: SHA }));
    expect(await dispatcher.resolveRef(repo, "main")).toBe(SHA);
    expect(calls[0]).toMatchObject({ url: `${API}/repository/commits/main`, token: "glpat-secret" });
    expect(asked).toEqual([`e1 ${repo.url}`]);
  });

  it("starts a pipeline with the commit, the environment and the deploy id", async () => {
    const { dispatcher, calls } = fake(() => Response.json({ id: 99, web_url: "https://gitlab.com/p/99" }, { status: 201 }));
    expect(await dispatcher.dispatch(repo, { ref: "main", sha: SHA, environment: "pro", marker: "deploy:x" })).toEqual({ runId: "99", runUrl: "https://gitlab.com/p/99" });
    expect(calls[0]!.body).toEqual({ ref: "main", variables: [{ key: "SHA", value: SHA }, { key: "ENVIRONMENT", value: "pro" }, { key: "DEPLOY_ID", value: "deploy:x" }] });
  });

  it("publishes the check as a commit status and tolerates repeating it", async () => {
    const check = { name: "memtrace/eval-gate", sha: SHA, status: "completed" as const, conclusion: "failure" as const, title: "No", summary: "", detailsUrl: null };
    const { dispatcher, calls } = fake(() => Response.json({}, { status: 201 }));
    await dispatcher.publishCheck(repo, check);
    expect(calls[0]).toMatchObject({ url: `${API}/statuses/${SHA}`, body: { state: "failed", name: "memtrace/eval-gate" } });
    await expect(fake(() => new Response('{"message":"Cannot transition status via :run from :running"}', { status: 400 })).dispatcher.publishCheck(repo, check)).resolves.toBeUndefined();
  });

  it("explains a rejected token without echoing it", async () => {
    const error = await fake(() => new Response("no", { status: 401 })).dispatcher.resolveRef(repo, "main").catch((e) => e);
    expect(error).toBeInstanceOf(CiUnavailableError);
    expect(error.message).not.toContain("glpat");
    await expect(fake(() => new Response("boom", { status: 500 })).dispatcher.resolveRef(repo, "main")).rejects.toBeInstanceOf(AssistantUpstreamError);
  });

  it("only talks to gitlab.com projects", () => {
    expect(parseGitlabRepo("https://gitlab.com/acme/weather.git")).toBe("acme/weather");
    expect(parseGitlabRepo("https://evil.gitlab.com.attacker.io/a/b")).toBeNull();
    expect(parseGitlabRepo("https://sub.gitlab.com/a/b")).toBeNull();
    expect(parseGitlabRepo("https://gitlab.com/acme")).toBeNull();
    expect(() => validateRepoConfig({ url: "https://gitlab.com/acme/weather,", provider: "gitlab", deployWorkflow: null, prGate: false })).toThrow(/Invalid repository/);
  });

  it("reads pipeline events and maps their status", () => {
    expect(parsePipelineEvent({ object_attributes: { id: 9, status: "success" }, project: { web_url: "https://gitlab.com/a/b" } })).toEqual({ id: "9", status: "success", htmlUrl: "https://gitlab.com/a/b/-/pipelines/9" });
    expect(parsePipelineEvent({ object_attributes: { id: 9, status: "success" }, project: { web_url: "javascript:alert(1)" } })?.htmlUrl).toBeNull();
    expect(parsePipelineEvent({})).toBeNull();
    expect(["success", "failed", "canceled", "pending", "running"].map(statusFromPipeline)).toEqual(["succeeded", "failed", "cancelled", "queued", "running"]);
  });
});
