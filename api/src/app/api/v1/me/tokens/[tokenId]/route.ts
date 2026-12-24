import { auditOrganization } from "@/adapters/inbound/http/audit-context";
import { requireUser } from "@/adapters/inbound/http/auth-context";
import { problem } from "@/adapters/inbound/http/problem";
import { getAccessTokens, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Revoca un token propio: deja de funcionar al instante. */
export async function DELETE(_request: Request, context: { params: Promise<{ tokenId: string }> }) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { tokenId } = await context.params;
  const revoked = await getAccessTokens().revoke(user.id, tokenId);
  if (!revoked) return problem(404, "Not Found", "Token not found");
  for (const org of await getIdentity().identityRepository.listOrganizationsForUser(user.id)) {
      await auditOrganization(user, org.id, "token.revoke", { type: "access_token", id: tokenId });
    }
    return new Response(null, { status: 204 });
}
