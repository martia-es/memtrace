import { getHandlers } from "@/dependency-container";
import { requirePermission } from "@/adapters/inbound/http/auth-context";

export const dynamic = "force-dynamic";

/** Un sandbox y lo que el harness hizo en él. Lleva los argumentos de los comandos (contenido), por eso pide el permiso técnico. */
export async function GET(request: Request, context: { params: Promise<{ experimentId: string; sandboxId: string }> }) {
  const { experimentId, sandboxId } = await context.params;
  const access = await requirePermission(experimentId, "trace:read_technical");
  if (access instanceof Response) return access;
  return getHandlers().getSandbox(request, access.scope, sandboxId);
}
