import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json, problem } from "@/adapters/inbound/http/problem";
import { getAvatars } from "@/dependency-container";
import { MAX_AVATAR_BYTES } from "@/domain/avatar";

export const dynamic = "force-dynamic";

/** Sube la foto propia: el cuerpo es la imagen tal cual. */
export async function PUT(request: Request) {
  return identityGuard(async () => {
    const user = await requireUser();
    if (user instanceof Response) return user;
    if (Number(request.headers.get("content-length") ?? 0) > MAX_AVATAR_BYTES) return problem(413, "Payload Too Large", "The image is too large");
    const image = await getAvatars().upload(user.id, new Uint8Array(await request.arrayBuffer()));
    return json({ image });
  });
}

/** Quita la foto subida y vuelve a la de Google/Microsoft, si hay. */
export async function DELETE() {
  return identityGuard(async () => {
    const user = await requireUser();
    if (user instanceof Response) return user;
    await getAvatars().remove(user.id);
    return new Response(null, { status: 204 });
  });
}
