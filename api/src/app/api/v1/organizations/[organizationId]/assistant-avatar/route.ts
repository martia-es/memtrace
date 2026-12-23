import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json, problem } from "@/adapters/inbound/http/problem";
import { getAppearance, getIdentity } from "@/dependency-container";
import { MAX_AVATAR_BYTES } from "@/domain/avatar";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ organizationId: string }> };

/** Avatar del asistente (R6). Lo ve quien ve la organización o alguno de sus experimentos. */
export async function GET(_request: Request, context: Context) {
  return identityGuard(async () => {
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;
    const { organizationId } = await context.params;
    const { identityRepository } = getIdentity();
    const visible =
      (await identityRepository.listExperimentsForUser(user.id)).some((e) => e.organizationId === organizationId) ||
      (await identityRepository.listOrganizationsForUser(user.id)).some((o) => o.id === organizationId);
    const avatar = visible ? await getAppearance().getAssistantAvatar(organizationId) : null;
    if (!avatar) return problem(404, "Not Found", "No assistant avatar");
    return new Response(new Uint8Array(avatar.bytes), {
      headers: { "Content-Type": avatar.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  });
}

async function requireOrgAdmin(context: Context): Promise<string | Response> {
  const user = await requireUser(await context.params);
  if (user instanceof Response) return user;
  const { organizationId } = await context.params;
  if (!(await getIdentity().authorizationService.canManageOrganization(user.id, organizationId))) {
    return problem(403, "Forbidden", "No permission to manage this organization's theme");
  }
  return organizationId;
}

export async function PUT(request: Request, context: Context) {
  return identityGuard(async () => {
    const organizationId = await requireOrgAdmin(context);
    if (organizationId instanceof Response) return organizationId;
    if (Number(request.headers.get("content-length") ?? 0) > MAX_AVATAR_BYTES) return problem(413, "Payload Too Large", "The image is too large");
    const image = await getAppearance().uploadAssistantAvatar(organizationId, new Uint8Array(await request.arrayBuffer()));
    return json({ image });
  });
}

export async function DELETE(_request: Request, context: Context) {
  return identityGuard(async () => {
    const organizationId = await requireOrgAdmin(context);
    if (organizationId instanceof Response) return organizationId;
    await getAppearance().removeAssistantAvatar(organizationId);
    return new Response(null, { status: 204 });
  });
}
