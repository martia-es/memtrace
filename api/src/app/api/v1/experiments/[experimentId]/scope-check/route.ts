import { ASSISTANT_READ, ASSISTANT_WRITE, requireAnyPermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json, problem } from "@/adapters/inbound/http/problem";
import { toCheckDto } from "@/adapters/inbound/http/scope-schemas";
import { getApprovedScopes } from "@/dependency-container";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ experimentId: string }> };

/** Declarado contra observado de `?environment=`, sin guardar nada. 404 si no hay una ficha válida. */
export async function GET(request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_READ);
    if (ctx instanceof Response) return ctx;
    const check = await getApprovedScopes().check(experimentId, new URL(request.url).searchParams.get("environment") ?? "");
    return check ? json(toCheckDto(check)) : problem(404, "Not Found", "No valid approval for this environment");
  });
}

/** Comprobar ahora: revisa los hashes, compara todos los entornos y guarda los hallazgos. */
export async function POST(_request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_WRITE);
    if (ctx instanceof Response) return ctx;
    const result = await getApprovedScopes().checkAndRecord(experimentId);
    return json({ checks: result.checks.map(toCheckDto), newFindings: result.newFindings });
  });
}
