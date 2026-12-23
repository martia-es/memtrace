import { ASSISTANT_READ, ASSISTANT_WRITE, requireAnyPermission } from "@/adapters/inbound/http/auth-context";
import { driftRecipientsBody } from "@/adapters/inbound/http/assistant-schemas";
import type { DriftRecipientsDto } from "@/adapters/inbound/http/contract";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { getAssistantRegistry, getAudit } from "@/dependency-container";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ experimentId: string }> };

/** A quién se escribe cuando el agente usa una conexión sin aprobar (ADR-053). */
export async function GET(_request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_READ);
    if (ctx instanceof Response) return ctx;
    return json({ recipients: await getAssistantRegistry().getDriftRecipients(experimentId) } satisfies DriftRecipientsDto);
  });
}

export async function PUT(request: Request, context: Ctx) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_WRITE);
    if (ctx instanceof Response) return ctx;
    const body = await parseJsonOrThrow(driftRecipientsBody, request);
    const recipients = await getAssistantRegistry().setDriftRecipients(experimentId, body.recipients);
    await getAudit().record({
      organizationId: ctx.organizationId,
      experimentId,
      actorUserId: ctx.user.id,
      actorLabel: ctx.user.email,
      action: "drift_recipients.update",
      targetType: "assistant",
      targetId: experimentId,
      metadata: { recipients: recipients.length },
    });
    return json({ recipients } satisfies DriftRecipientsDto);
  });
}
