import { actorOf, auditExperiment } from "@/adapters/inbound/http/audit-context";
import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { looseObjectBody, parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { getIdentity, getIncidents } from "@/dependency-container";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ organizationId: string; incidentId: string }> };

/** Un incidente con su historial. Si quien mira es de una consultora, el cliente lo ve en su auditoría. */
export async function GET(_request: Request, context: Context) {
  return identityGuard(async () => {
    const { organizationId, incidentId } = await context.params;
    const user = await requireUser({ organizationId });
    if (user instanceof Response) return user;
    const detail = await getIncidents().get(user.id, organizationId, incidentId);
    const experimentId = detail.incident.experimentId;
    const access = await getIdentity().authorizationService.resolveExperimentAccess(user.id, experimentId);
    if (access?.viaPartner) await auditExperiment(user, experimentId, "partner.access", { type: "experiment", id: experimentId }, "view");
    return json(detail);
  });
}

/** Cambia los campos que vengan. Requiere `incident:manage` sobre el agente. */
export async function PATCH(request: Request, context: Context) {
  return identityGuard(async () => {
    const { organizationId, incidentId } = await context.params;
    const user = await requireUser({ organizationId });
    if (user instanceof Response) return user;
    const body = await parseJsonOrThrow(looseObjectBody, request);
    return json(await getIncidents().update({ userId: user.id, email: actorOf(user).email }, organizationId, incidentId, body));
  });
}
