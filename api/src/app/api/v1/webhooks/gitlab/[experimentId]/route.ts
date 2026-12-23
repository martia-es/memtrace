import { parsePipelineEvent } from "@/adapters/inbound/http/gitlab-webhook";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json, problem } from "@/adapters/inbound/http/problem";
import { countRejected, rejectedTooOften } from "@/adapters/inbound/http/rate-limit";
import { getCiCredentials, getDeploy } from "@/dependency-container";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ experimentId: string }> };

/**
 * Webhook de GitLab (ADR-064): avisa de cómo va el pipeline de despliegue. No usa sesión: GitLab manda en
 * `X-Gitlab-Token` el secreto que MemTrace generó para ese agente.
 */
export async function POST(request: Request, context: Ctx) {
  return identityGuard(async () => {
    const blocked = await rejectedTooOften(request);
    if (blocked) return blocked;
    const { experimentId } = await context.params;
    if (!(await getCiCredentials().verifyWebhook(experimentId, request.headers.get("x-gitlab-token")))) {
      await countRejected(request);
      return problem(401, "Unauthorized", "Invalid token");
    }
    if (request.headers.get("x-gitlab-event") !== "Pipeline Hook") return json({ ignored: true });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return problem(400, "Bad Request", "Invalid JSON");
    }
    const event = parsePipelineEvent(body);
    if (!event) return problem(400, "Bad Request", "Not a pipeline event");
    const run = await getDeploy().applyPipelineEvent(experimentId, event);
    return json({ matched: run !== null, status: run?.status ?? null });
  });
}
