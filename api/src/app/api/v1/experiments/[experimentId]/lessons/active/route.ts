import { requireExperimentAccess } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { getLessons } from "@/dependency-container";

export const dynamic = "force-dynamic";

/**
 * Las reglas que el agente debe recibir en `environment` (ADR-104). `tool`, `intent` y `errorCategory` (repetibles) filtran.
 * Con la clave del agente (solo las suyas) o con sesión y `experiment:read`.
 */
export async function GET(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const access = await requireExperimentAccess(experimentId, request);
    if (access instanceof Response) return access;
    const query = new URL(request.url).searchParams;
    const filters = { tools: query.getAll("tool"), intents: query.getAll("intent"), errorCategories: query.getAll("errorCategory") };
    return json({ items: await getLessons().active(experimentId, query.get("environment"), filters) });
  });
}
