import { requireUser } from "@/adapters/inbound/http/auth-context";
import type { PendingConnectionsResponse } from "@/adapters/inbound/http/contract";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { getAlerts, getAssistantRegistry, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/**
 * Conexiones usadas y sin aprobar (ADR-053) de los agentes que la persona puede leer (`experiment:read`), para la campana.
 * «Leída» usa la misma marca que el resto de avisos (ADR-094).
 */
export async function GET() {
  return identityGuard(async () => {
    const user = await requireUser();
    if (user instanceof Response) return user;
    const experiments = await getIdentity().identityRepository.listExperimentsForUser(user.id);
    const readable = experiments.filter((e) => e.permissions.includes("experiment:read")).map((e) => e.id);
    const [items, readAt] = await Promise.all([getAssistantRegistry().listPendingConnections(readable), getAlerts().notificationsReadAt(user.id)]);
    const mark = readAt === null ? null : new Date(readAt).getTime();
    return json({ items: items.map((c) => ({ ...c, read: mark !== null && new Date(c.at).getTime() <= mark })) } satisfies PendingConnectionsResponse);
  });
}
