import { requireUser } from "@/adapters/inbound/http/auth-context";
import { problem } from "@/adapters/inbound/http/problem";
import { getAccessTokens } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Revoca un token propio: deja de funcionar al instante. */
export async function DELETE(_request: Request, context: { params: Promise<{ tokenId: string }> }) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { tokenId } = await context.params;
  const revoked = await getAccessTokens().revoke(user.id, tokenId);
  if (!revoked) return problem(404, "Not Found", "Token not found");
  return new Response(null, { status: 204 });
}
