import { actorOf } from "@/adapters/inbound/http/audit-context";
import { requireOrganizationPermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { looseObjectBody, parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { getIncidents } from "@/dependency-container";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ organizationId: string }> };

/** Direcciones extra que reciben los avisos de plazo. Las ve y cambia gobierno (`governance:manage`). */
export async function GET(_request: Request, context: Context) {
  return identityGuard(async () => {
    const { organizationId } = await context.params;
    const user = await requireOrganizationPermission(organizationId, "governance:manage");
    if (user instanceof Response) return user;
    return json({ emails: await getIncidents().getRecipients(organizationId) });
  });
}

export async function PUT(request: Request, context: Context) {
  return identityGuard(async () => {
    const { organizationId } = await context.params;
    const user = await requireOrganizationPermission(organizationId, "governance:manage");
    if (user instanceof Response) return user;
    const body = await parseJsonOrThrow(looseObjectBody, request);
    return json({ emails: await getIncidents().setRecipients({ userId: user.id, email: actorOf(user).email }, organizationId, body.emails) });
  });
}
