import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { toMetricReportDto } from "@/adapters/inbound/http/mappers";
import { json, problem } from "@/adapters/inbound/http/problem";
import { setMetricReportLayoutBody } from "@/adapters/inbound/http/schemas";
import { getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Reemplaza por completo el layout del informe (ADR-107): el editor siempre guarda el documento entero. */
export async function PUT(request: Request, context: { params: Promise<{ experimentId: string; reportId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, reportId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.canReadExperiment(user.id, experimentId))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }
    const { layout } = await parseJsonOrThrow(setMetricReportLayoutBody, request);
    await identityRepository.setMetricReportLayout(experimentId, reportId, layout);
    const report = await identityRepository.getMetricReport(experimentId, reportId);
    if (!report) return problem(404, "Not Found", "Report not found");
    return json(toMetricReportDto(report));
  });
}
