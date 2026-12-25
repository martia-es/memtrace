import { auditExperiment } from "@/adapters/inbound/http/audit-context";
import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import type { QueueConversationResponse } from "@/adapters/inbound/http/contract";
import { getAnnotationQueues } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** La copia de la conversación del item, para leerla cuando la traza ya caducó (ADR-084). Mismo permiso que la traza. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string; queueId: string; itemId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, queueId, itemId } = await context.params;
    const ctx = await requirePermission(experimentId, "experiment:read");
    if (ctx instanceof Response) return ctx;
    // abrir el contenido se audita igual que abrir la traza (ADR-084)
    await auditExperiment(ctx.user, experimentId, "trace.view", { type: "queue_item", id: itemId }, "view");
    const copy = await getAnnotationQueues().conversation({ userId: ctx.user.id, experimentId, serviceName: ctx.serviceName }, queueId, itemId);
    return json({ messages: copy?.messages ?? null } satisfies QueueConversationResponse);
  });
}
