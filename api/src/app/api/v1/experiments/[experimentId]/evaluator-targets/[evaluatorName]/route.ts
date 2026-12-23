import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { toEvaluatorTargetDto } from "@/adapters/inbound/http/mappers";
import { json, problem } from "@/adapters/inbound/http/problem";
import { setEvaluatorTargetBody } from "@/adapters/inbound/http/schemas";
import { getEvaluatorTargets, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ experimentId: string; evaluatorName: string }> };

/** Fija el objetivo de pass rate de un evaluador (ADR-108). Afecta a los gates de deploy y de prompts: `evaluator:manage`. */
export async function PUT(request: Request, context: Context) {
  return identityGuard(async () => {
    const { experimentId, evaluatorName } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    if (!(await getIdentity().authorizationService.can(user.id, experimentId, "evaluator:manage"))) {
      return problem(403, "Forbidden", "Missing permission: evaluator:manage");
    }
    const body = await parseJsonOrThrow(setEvaluatorTargetBody, request);
    return json(toEvaluatorTargetDto(await getEvaluatorTargets().set(experimentId, decodeURIComponent(evaluatorName), body.targetPassRate, user.id)));
  });
}

/** Quita el objetivo propio: el evaluador vuelve al 80 % por defecto. Idempotente. */
export async function DELETE(_request: Request, context: Context) {
  return identityGuard(async () => {
    const { experimentId, evaluatorName } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    if (!(await getIdentity().authorizationService.can(user.id, experimentId, "evaluator:manage"))) {
      return problem(403, "Forbidden", "Missing permission: evaluator:manage");
    }
    await getEvaluatorTargets().remove(experimentId, decodeURIComponent(evaluatorName));
    return new Response(null, { status: 204 });
  });
}
