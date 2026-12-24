import { actorOf } from "@/adapters/inbound/http/audit-context";
import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { looseObjectBody, parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { getIncidents } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Incidentes graves de los agentes que la persona puede ver en la organización (ADR-112), con su plazo. */
export async function GET(_request: Request, context: { params: Promise<{ organizationId: string }> }) {
  return identityGuard(async () => {
    const { organizationId } = await context.params;
    const user = await requireUser({ organizationId });
    if (user instanceof Response) return user;
    return json(await getIncidents().list(user.id, organizationId));
  });
}

/** Abre un incidente. Requiere `incident:manage` sobre el agente. */
export async function POST(request: Request, context: { params: Promise<{ organizationId: string }> }) {
  return identityGuard(async () => {
    const { organizationId } = await context.params;
    const user = await requireUser({ organizationId });
    if (user instanceof Response) return user;
    const body = await parseJsonOrThrow(looseObjectBody, request);
    return json(await getIncidents().create({ userId: user.id, email: actorOf(user).email }, organizationId, body), 201);
  });
}
