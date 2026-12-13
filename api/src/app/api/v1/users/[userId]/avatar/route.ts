import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { problem } from "@/adapters/inbound/http/problem";
import { getAvatars } from "@/dependency-container";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Foto subida por una persona. Requiere sesión; la URL lleva `?v=` y por eso se puede cachear. */
export async function GET(_request: Request, context: { params: Promise<{ userId: string }> }) {
  return identityGuard(async () => {
    const user = await requireUser();
    if (user instanceof Response) return user;
    const { userId } = await context.params;
    const avatar = UUID.test(userId) ? await getAvatars().get(userId) : null;
    if (!avatar) return problem(404, "Not Found", "No photo");
    return new Response(new Uint8Array(avatar.bytes), {
      headers: { "Content-Type": avatar.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  });
}
