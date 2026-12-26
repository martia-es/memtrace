import { getDatasetGeneration, getHandlers, getIdentity } from "@/dependency-container";
import { requireExperimentAccess } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";

export const dynamic = "force-dynamic";

/** «Comprobar Mem»: mismo acceso que los hallazgos. Del modelo de IA solo sale si hay uno. */
export async function GET(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const access = await requireExperimentAccess(experimentId, request);
    if (access instanceof Response) return access;
    const experiment = await getIdentity().identityRepository.getExperiment(experimentId);
    const configured = experiment ? (await getDatasetGeneration().getSettings(experiment.organizationId)).configured : false;
    return getHandlers().memReadiness(request, access.scope, configured);
  });
}
