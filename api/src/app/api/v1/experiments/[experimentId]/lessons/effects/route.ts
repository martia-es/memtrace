import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { getLessonEffects } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** ¿Funcionan las reglas activas? Antes y después por regla y entorno (ADR-104). Requiere `lesson:read`. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const access = await requirePermission(experimentId, "lesson:read");
    if (access instanceof Response) return access;
    return json({ items: await getLessonEffects().list(experimentId) });
  });
}
