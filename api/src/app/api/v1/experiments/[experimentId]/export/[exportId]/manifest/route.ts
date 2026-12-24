import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json, problem } from "@/adapters/inbound/http/problem";
import { findManifest } from "@/application/export-manifest";
import { getAudit } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Comprobante de una descarga de datos de este experimento (ADR-084). Requiere `data:export`. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string; exportId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, exportId } = await context.params;
    const access = await requirePermission(experimentId, "data:export");
    if (access instanceof Response) return access;
    const found = await findManifest(getAudit(), access.organizationId, exportId);
    if (!found || found.experimentId !== experimentId) return problem(404, "Not Found", "No completed export with that id");
    const { experimentId: _experimentId, ...manifest } = found;
    return json(manifest);
  });
}
