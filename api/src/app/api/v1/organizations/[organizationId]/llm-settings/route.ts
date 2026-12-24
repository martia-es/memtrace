import { auditOrganization } from "@/adapters/inbound/http/audit-context";
import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json, problem } from "@/adapters/inbound/http/problem";
import { llmSettingsBody } from "@/adapters/inbound/http/schemas";
import { getDatasetGeneration, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ organizationId: string }> };

async function requireOrgManager(context: Context): Promise<{ organizationId: string; user: { id: string; email: string } } | Response> {
  const { organizationId } = await context.params;
  const user = await requireUser(await context.params);
  if (user instanceof Response) return user;
  if (!(await getIdentity().authorizationService.canInOrganization(user.id, organizationId, "org:manage"))) {
    return problem(403, "Forbidden", "No permission to manage this organization's AI model");
  }
  return { organizationId, user };
}

/** Modelo de IA de la organización (ADR-111). La clave nunca se devuelve. */
export async function GET(_request: Request, context: Context) {
  return identityGuard(async () => {
    const access = await requireOrgManager(context);
    if (access instanceof Response) return access;
    return json(await getDatasetGeneration().getSettings(access.organizationId));
  });
}

export async function PUT(request: Request, context: Context) {
  return identityGuard(async () => {
    const access = await requireOrgManager(context);
    if (access instanceof Response) return access;
    const body = await parseJsonOrThrow(llmSettingsBody, request);
    const saved = await getDatasetGeneration().saveSettings(access.organizationId, body, access.user.id);
    await auditOrganization(access.user, access.organizationId, "llm_settings.update", { type: "organization", id: access.organizationId }, { baseUrl: body.baseUrl, model: body.model, keyChanged: !!body.apiKey });
    return json(saved);
  });
}

export async function DELETE(_request: Request, context: Context) {
  return identityGuard(async () => {
    const access = await requireOrgManager(context);
    if (access instanceof Response) return access;
    if (await getDatasetGeneration().deleteSettings(access.organizationId)) {
      await auditOrganization(access.user, access.organizationId, "llm_settings.delete", { type: "organization", id: access.organizationId }, {});
    }
    return new Response(null, { status: 204 });
  });
}
