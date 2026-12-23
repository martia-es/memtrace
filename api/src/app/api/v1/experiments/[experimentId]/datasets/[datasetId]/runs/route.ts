import { requireExperimentAccess, requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { groupAggregatesByRun, toDatasetRunSummaryDto, toDatasetRunsListResponse } from "@/adapters/inbound/http/mappers";
import { json, problem } from "@/adapters/inbound/http/problem";
import { submitDatasetRunBody } from "@/adapters/inbound/http/schemas";
import { getEvaluation, getIdentity, getPrGate, getScores } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Lista las ejecuciones de un dataset, cada una con sus métricas agregadas (dashboard, sesión únicamente). */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string; datasetId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, datasetId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.canReadExperiment(user.id, experimentId))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }
    const experiment = await identityRepository.getExperiment(experimentId);
    const dataset = await identityRepository.getDataset(datasetId);
    if (!experiment || !dataset || dataset.experimentId !== experimentId) return problem(404, "Not Found", "Dataset not found");

    const runs = await identityRepository.listDatasetRuns(datasetId);
    const aggregatesByRun = groupAggregatesByRun(await getScores().aggregateForRuns({ experimentId: experiment.id, serviceName: experiment.serviceName }, runs.map((r) => r.id)));
    return json(toDatasetRunsListResponse(runs, aggregatesByRun));
  });
}

/**
 * Sube el resultado de una ejecución (`memtrace.eval.MemTraceResultsSink.save()`, ADR-028):
 * inserta los scores en ClickHouse y crea el registro de metadatos en PostgreSQL. Con `complete: false`
 * el run queda abierto para recibir más lotes en `runs/{runId}/items` (ADR-034).
 */
export async function POST(request: Request, context: { params: Promise<{ experimentId: string; datasetId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, datasetId } = await context.params;
    const access = await requireExperimentAccess(experimentId, request);
    if (access instanceof Response) return access;

    const { identityRepository } = getIdentity();
    const dataset = await identityRepository.getDataset(datasetId);
    if (!dataset || dataset.experimentId !== experimentId) return problem(404, "Not Found", "Dataset not found");

    const { name, items, datasetVersion, complete, revision, runGroup, kind } = await parseJsonOrThrow(submitDatasetRunBody, request);
    const run = await getEvaluation().submitDatasetRun(
      access.scope,
      datasetId,
      name,
      items.map((i) => ({
        input: i.input,
        expectedOutput: i.expectedOutput ?? null,
        output: i.output ?? null,
        traceId: i.traceId ?? null,
        error: i.error ?? null,
        scores: i.scores,
      })),
      datasetVersion,
      complete,
      revision ? { sha: revision.sha.toLowerCase(), dirty: revision.dirty } : null,
      runGroup,
      kind,
    );
    void getPrGate().onRunChanged(experimentId, run); // check del PR (ADR-064 fase 3): efecto secundario, no frena la subida
    return json(toDatasetRunSummaryDto(run), 201);
  });
}
