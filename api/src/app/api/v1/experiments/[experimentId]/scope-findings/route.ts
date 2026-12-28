import { ASSISTANT_READ, requireAnyPermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { getApprovedScopes } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Diferencias encontradas, con quién aprobó, cuándo y con qué evidencia. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_READ);
    if (ctx instanceof Response) return ctx;
    return json({ items: await getApprovedScopes().findings([experimentId]) });
  });
}
