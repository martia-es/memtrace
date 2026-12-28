import { auditExperiment } from "@/adapters/inbound/http/audit-context";
import { ASSISTANT_GOVERN, ASSISTANT_READ, requireAnyPermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { approveScopeBody, toScopeDto } from "@/adapters/inbound/http/scope-schemas";
import { getApprovedScopes } from "@/dependency-container";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ experimentId: string }> };

/** Fichas firmadas del agente (ADR-113), las más nuevas primero. */
export async function GET(_request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_READ);
    if (ctx instanceof Response) return ctx;
    return json({ items: (await getApprovedScopes().list(experimentId)).map(toScopeDto) });
  });
}

/** Firma lo aprobado para un entorno; sustituye a la ficha anterior. */
export async function POST(request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_GOVERN);
    if (ctx instanceof Response) return ctx;
    const body = await parseJsonOrThrow(approveScopeBody, request);
    const scope = await getApprovedScopes().approve(experimentId, body, { id: ctx.user.id, email: ctx.user.email });
    await auditExperiment(ctx.user, experimentId, "approved_scope.sign", { type: "approved_scope", id: scope.id }, "best-effort", { environment: scope.environment, hash: scope.hash });
    return json(toScopeDto(scope), 201);
  });
}
