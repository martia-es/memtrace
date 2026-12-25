import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { getAnnotationQueues } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Saca el item de la cola y borra su copia de la conversación; las etiquetas ya guardadas se conservan. */
export async function DELETE(_request: Request, context: { params: Promise<{ experimentId: string; queueId: string; itemId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, queueId, itemId } = await context.params;
    const ctx = await requirePermission(experimentId, "queue:manage");
    if (ctx instanceof Response) return ctx;
    await getAnnotationQueues().removeItem(experimentId, queueId, itemId);
    return new Response(null, { status: 204 });
  });
}
