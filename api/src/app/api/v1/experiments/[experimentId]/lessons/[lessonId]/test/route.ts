import { limitExpensive } from "@/adapters/inbound/http/rate-limit";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { json } from "@/adapters/inbound/http/problem";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { lessonTestBody } from "@/adapters/inbound/http/schemas";
import { getLessonTests } from "@/dependency-container";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Repite una conversación fallida en el agente real con la regla puesta. Ejecuta sus tools: `lesson:approve` y nunca producción. */
export async function POST(request: Request, context: { params: Promise<{ experimentId: string; lessonId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, lessonId } = await context.params;
    const ctx = await requirePermission(experimentId, "lesson:approve");
    if (ctx instanceof Response) return ctx;
    const limited = await limitExpensive(ctx.user.id);
    if (limited) return limited;
    const body = await parseJsonOrThrow(lessonTestBody, request);
    return json(await getLessonTests().run(ctx.scope, lessonId, ctx.user.id, body));
  });
}
