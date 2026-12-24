import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json, problem } from "@/adapters/inbound/http/problem";
import { findManifest } from "@/application/export-manifest";
import { getAudit, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Comprobante de una descarga de la organización, de auditoría o de datos (ADR-084). Requiere `audit:read`. */
export async function GET(_request: Request, context: { params: Promise<{ organizationId: string; exportId: string }> }) {
  return identityGuard(async () => {
    const { organizationId, exportId } = await context.params;
    const user = await requireUser({ organizationId });
    if (user instanceof Response) return user;
    if (!(await getIdentity().authorizationService.canInOrganization(user.id, organizationId, "audit:read"))) return problem(403, "Forbidden", "Missing permission: audit:read");
    const found = await findManifest(getAudit(), organizationId, exportId);
    if (!found) return problem(404, "Not Found", "No completed export with that id");
    const { experimentId: _experimentId, ...manifest } = found;
    return json(manifest);
  });
}
