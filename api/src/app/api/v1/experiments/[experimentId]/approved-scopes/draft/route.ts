import { ASSISTANT_GOVERN, requireAnyPermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { getApprovedScopes } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** La ficha de `?environment=` prerrellenada con lo que se ve ahora, para revisarla antes de firmar. */
export async function GET(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requireAnyPermission(experimentId, ASSISTANT_GOVERN);
    if (ctx instanceof Response) return ctx;
    return json(await getApprovedScopes().draft(experimentId, new URL(request.url).searchParams.get("environment") ?? ""));
  });
}
