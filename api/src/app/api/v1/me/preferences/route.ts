import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow, userPreferencesBody } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { getAppearance } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Preferencias propias (R6): cómo abrir el asistente. `null` = lo que diga la organización. */
export async function PUT(request: Request) {
  return identityGuard(async () => {
    const user = await requireUser();
    if (user instanceof Response) return user;
    const { assistantMode } = await parseJsonOrThrow(userPreferencesBody, request);
    await getAppearance().setAssistantMode(user.id, assistantMode);
    return json({ assistantMode });
  });
}
