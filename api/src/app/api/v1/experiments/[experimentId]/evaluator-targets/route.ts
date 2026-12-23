import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { toEvaluatorTargetsListResponse } from "@/adapters/inbound/http/mappers";
import { json, problem } from "@/adapters/inbound/http/problem";
import { getEvaluatorTargets, getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Lista los objetivos de pass rate propios de los evaluadores del experimento (ADR-108). Cualquier miembro. Sin fila = 80 % por defecto. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    if (!(await getIdentity().authorizationService.canReadExperiment(user.id, experimentId))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }
    return json(toEvaluatorTargetsListResponse(await getEvaluatorTargets().list(experimentId)));
  });
}
