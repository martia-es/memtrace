import { auditOrganization } from "@/adapters/inbound/http/audit-context";
import { requireUser } from "@/adapters/inbound/http/auth-context";
import { json, problem } from "@/adapters/inbound/http/problem";
import { getAccessTokens, getIdentity } from "@/dependency-container";
import { ValidationError } from "@/domain/errors";

export const dynamic = "force-dynamic";

/** Tokens de acceso personales vigentes de quien pregunta (ADR-110), sin el valor en claro. */
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  return json({ items: await getAccessTokens().list(user.id) });
}

/** Crea un token (para el MCP). El valor en claro solo se devuelve aquí, una vez. */
export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const body = (await request.json().catch(() => null)) as { name?: unknown; expiresInDays?: unknown } | null;
  try {
    const { token, plaintext } = await getAccessTokens().create(user.id, body?.name, body?.expiresInDays);
    for (const org of await getIdentity().identityRepository.listOrganizationsForUser(user.id)) {
      await auditOrganization(user, org.id, "token.create", { type: "access_token", id: token.id });
    }
    return json({ ...token, plaintext }, 201);
  } catch (error) {
    if (error instanceof ValidationError) return problem(400, "Bad Request", error.message, error.fields);
    throw error;
  }
}
