import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { toDatasetFolderDto } from "@/adapters/inbound/http/mappers";
import { json, problem } from "@/adapters/inbound/http/problem";
import { datasetFolderBody } from "@/adapters/inbound/http/schemas";
import { getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Carpetas de datasets del experimento, con cuántos datasets tiene cada una (dashboard, sesión). */
export async function GET(_request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.canReadExperiment(user.id, experimentId))) return problem(403, "Forbidden", "No access to this experiment");

    const [folders, datasets] = await Promise.all([identityRepository.listDatasetFolders(experimentId), identityRepository.listDatasets(experimentId)]);
    return json({ items: folders.map((f) => toDatasetFolderDto(f, datasets.filter((d) => d.folderId === f.id).length)) });
  });
}

/** Crea una carpeta. El nombre no puede repetir el de otra del experimento (409). Requiere `dataset:write`. */
export async function POST(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.can(user.id, experimentId, "dataset:write"))) return problem(403, "Forbidden", "No access to this experiment");

    const { name } = await parseJsonOrThrow(datasetFolderBody, request);
    return json(toDatasetFolderDto(await identityRepository.createDatasetFolder(experimentId, name), 0), 201);
  });
}
