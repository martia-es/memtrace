import { z } from "zod";
import { auditExperiment } from "@/adapters/inbound/http/audit-context";
import { ASSISTANT_GOVERN, ASSISTANT_READ, requireAnyPermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { getCiCredentials } from "@/dependency-container";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ experimentId: string }> };

const body = z.object({ token: z.string().min(1).max(300) });

/** Si el agente tiene token de GitLab (ADR-064). El token nunca se devuelve. */
export async function GET(_request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_READ);
    if (ctx instanceof Response) return ctx;
    return json(await getCiCredentials().status(experimentId));
  });
}

/** Guarda o sustituye el token. La respuesta lleva, una sola vez, el secreto del webhook. */
export async function PUT(request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_GOVERN);
    if (ctx instanceof Response) return ctx;
    const { token } = await parseJsonOrThrow(body, request);
    const saved = await getCiCredentials().save(experimentId, token, ctx.user.id);
    await auditExperiment(ctx.user, experimentId, "ci_credential.saved", { type: "experiment", id: experimentId });
    return json(saved);
  });
}

export async function DELETE(_request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_GOVERN);
    if (ctx instanceof Response) return ctx;
    if (await getCiCredentials().remove(experimentId)) {
      await auditExperiment(ctx.user, experimentId, "ci_credential.deleted", { type: "experiment", id: experimentId });
    }
    return new Response(null, { status: 204 });
  });
}
