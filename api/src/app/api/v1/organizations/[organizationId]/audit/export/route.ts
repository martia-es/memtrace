import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { jsonlResponse } from "@/adapters/inbound/http/jsonl-response";
import { json, problem } from "@/adapters/inbound/http/problem";
import { limitExpensive } from "@/adapters/inbound/http/rate-limit";
import { getAudit, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/**
 * Descarga el registro de auditoría como JSON Lines, de antiguo a nuevo (ADR-084): `?from=&to=` (ISO 8601, como mucho 31 días).
 * Requiere `audit:read`. La descarga queda registrada antes del primer byte; `X-Export-Id` sirve para pedir su comprobante.
 * Con `dryRun=1` solo valida y devuelve `{ rows, maxRows }`, sin registrar nada.
 */
export async function GET(request: Request, context: { params: Promise<{ organizationId: string }> }) {
  return identityGuard(async () => {
    const { organizationId } = await context.params;
    const user = await requireUser({ organizationId });
    if (user instanceof Response) return user;
    if (!(await getIdentity().authorizationService.canInOrganization(user.id, organizationId, "audit:read"))) return problem(403, "Forbidden", "Missing permission: audit:read");
    const limited = await limitExpensive(user.id);
    if (limited) return limited;

    const q = new URL(request.url).searchParams;
    const range = { from: q.get("from"), to: q.get("to") };
    if (q.get("dryRun") === "1") return json(await getAudit().previewExport(organizationId, range));
    return jsonlResponse(await getAudit().startExport({ organizationId, actor: { userId: user.id, email: user.email }, ...range }));
  });
}
