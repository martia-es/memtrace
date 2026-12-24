import { auditExperiment } from "@/adapters/inbound/http/audit-context";
import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { toDatasetDto } from "@/adapters/inbound/http/mappers";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json, problem } from "@/adapters/inbound/http/problem";
import { updateDatasetBody } from "@/adapters/inbound/http/schemas";
import { DatasetFolderNotFoundError, DatasetNameTakenError } from "@/domain/errors";
import { getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Detalle de un dataset (dashboard, sesión únicamente): nombre + nº de runs/versiones. */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string; datasetId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, datasetId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.canReadExperiment(user.id, experimentId))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }
    const dataset = await identityRepository.getDataset(datasetId);
    if (!dataset || dataset.experimentId !== experimentId) return problem(404, "Not Found", "Dataset not found");

    const [runs, versions] = await Promise.all([identityRepository.listDatasetRuns(datasetId), identityRepository.listDatasetVersions(datasetId)]);
    return json(toDatasetDto(dataset, runs.length, versions.length, versions[0]?.major ?? 1, versions[0]?.minor ?? 0, runs[0] ?? null, [], versions[0] ? { itemCount: (await identityRepository.listDatasetItems(versions[0].id)).length, createdAt: versions[0].createdAt } : null));
  });
}

/**
 * Cambia la categoría (o la quita con `null`), el nombre o la carpeta de un dataset (`folderId: null` lo saca de su carpeta).
 * El nombre no puede repetir el de otro dataset del experimento (409). Requiere `dataset:write`.
 */
export async function PATCH(request: Request, context: { params: Promise<{ experimentId: string; datasetId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, datasetId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.can(user.id, experimentId, "dataset:write"))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }
    const dataset = await identityRepository.getDataset(datasetId);
    if (!dataset || dataset.experimentId !== experimentId) return problem(404, "Not Found", "Dataset not found");

    const { category, name, folderId } = await parseJsonOrThrow(updateDatasetBody, request);
    if (name !== undefined && name !== dataset.name) {
      const taken = (await identityRepository.listDatasets(experimentId)).some((d) => d.id !== datasetId && d.name.toLowerCase() === name.toLowerCase());
      if (taken) throw new DatasetNameTakenError("dataset", name);
      await identityRepository.setDatasetName(datasetId, name);
    }
    if (folderId !== undefined) {
      if (folderId !== null) {
        const folder = await identityRepository.getDatasetFolder(folderId);
        if (!folder || folder.experimentId !== experimentId) throw new DatasetFolderNotFoundError();
      }
      await identityRepository.setDatasetFolder(datasetId, folderId);
    }
    if (category !== undefined) await identityRepository.setDatasetCategory(datasetId, category);
    return json({ id: datasetId, name: name ?? dataset.name, category: category === undefined ? dataset.category : category, folderId: folderId === undefined ? dataset.folderId : folderId });
  });
}

/** Borra un dataset y, en cascada, sus versiones/items/runs (ADR-031). */
export async function DELETE(_request: Request, context: { params: Promise<{ experimentId: string; datasetId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, datasetId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.can(user.id, experimentId, "dataset:write"))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }
    const dataset = await identityRepository.getDataset(datasetId);
    if (!dataset || dataset.experimentId !== experimentId) return problem(404, "Not Found", "Dataset not found");

    await identityRepository.deleteDataset(datasetId);
    await auditExperiment(user, experimentId, "dataset.delete", { type: "dataset", id: datasetId });
    return new Response(null, { status: 204 });
  });
}
