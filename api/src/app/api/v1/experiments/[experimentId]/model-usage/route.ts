import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { getModelQuality } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Gasto del agente por modelo (últimos 30 días) y alternativa más barata de calidad parecida (ADR-025). Requiere `experiment:read`. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const access = await requirePermission(experimentId, "experiment:read");
    if (access instanceof Response) return access;
    return json(await getModelQuality().modelUsage({ organizationId: access.organizationId, scope: access.scope }));
  });
}
