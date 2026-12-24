import { auditExperiment } from "@/adapters/inbound/http/audit-context";
import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { looseObjectBody, parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { getLessonDrafts, getTraceQueryService } from "@/dependency-container";

export const dynamic = "force-dynamic";

/**
 * Redacta con el modelo de IA de la organización una lección para un hallazgo (`findingId`; `from`/`to` acotan la pasada).
 * No guarda nada. 409 si la organización no tiene modelo configurado. Requiere `lesson:review`.
 */
export async function POST(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const access = await requirePermission(experimentId, "lesson:review");
    if (access instanceof Response) return access;
    const body = await parseJsonOrThrow(looseObjectBody, request);
    const date = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v) : undefined);
    const result = await getLessonDrafts().draft(access.organizationId, body.findingId, () =>
      getTraceQueryService().getMemPatterns({ from: date(body.from), to: date(body.to), scope: access.scope }),
    );
    // queda constancia de que datos del hallazgo salieron hacia el modelo
    await auditExperiment(access.user, experimentId, "lesson.draft", { type: "experiment", id: experimentId }, "view");
    return json(result);
  });
}
