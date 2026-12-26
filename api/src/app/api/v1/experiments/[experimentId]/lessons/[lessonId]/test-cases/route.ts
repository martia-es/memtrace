import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { json } from "@/adapters/inbound/http/problem";
import { getLessonTests } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Conversaciones que salieron mal para probar la regla. Muestra lo que se dijo: exige `lesson:approve`. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string; lessonId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, lessonId } = await context.params;
    const ctx = await requirePermission(experimentId, "lesson:approve");
    if (ctx instanceof Response) return ctx;
    return json({ items: await getLessonTests().cases(ctx.scope, lessonId) });
  });
}
