import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { getAlerts, getApprovedScopes, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Hallazgos de los agentes que la persona puede leer (`experiment:read`), para la campana (ADR-094). */
export async function GET() {
  return identityGuard(async () => {
    const user = await requireUser();
    if (user instanceof Response) return user;
    const experiments = await getIdentity().identityRepository.listExperimentsForUser(user.id);
    const readable = experiments.filter((e) => e.permissions.includes("experiment:read")).map((e) => e.id);
    const [items, readAt] = await Promise.all([getApprovedScopes().findings(readable, 50), getAlerts().notificationsReadAt(user.id)]);
    const mark = readAt === null ? null : new Date(readAt).getTime();
    return json({ items: items.map((f) => ({ ...f, read: mark !== null && new Date(f.createdAt).getTime() <= mark })) });
  });
}
