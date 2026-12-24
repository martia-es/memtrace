import { auditExperiment } from "@/adapters/inbound/http/audit-context";
import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json, problem } from "@/adapters/inbound/http/problem";
import { datasetFolderBody } from "@/adapters/inbound/http/schemas";
import { getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ experimentId: string; folderId: string }> };

/** Renombra una carpeta (409 si ya hay otra con ese nombre). Requiere `dataset:write`. */
export async function PATCH(request: Request, context: Context) {
  return identityGuard(async () => {
    const { experimentId, folderId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.can(user.id, experimentId, "dataset:write"))) return problem(403, "Forbidden", "No access to this experiment");
    const folder = await identityRepository.getDatasetFolder(folderId);
    if (!folder || folder.experimentId !== experimentId) return problem(404, "Not Found", "Folder not found");

    const { name } = await parseJsonOrThrow(datasetFolderBody, request);
    await identityRepository.renameDatasetFolder(folderId, name);
    return json({ id: folderId, name });
  });
}

/** Borra una carpeta. Sus datasets no se borran: quedan sin carpeta. Requiere `dataset:write`. */
export async function DELETE(_request: Request, context: Context) {
  return identityGuard(async () => {
    const { experimentId, folderId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.can(user.id, experimentId, "dataset:write"))) return problem(403, "Forbidden", "No access to this experiment");
    const folder = await identityRepository.getDatasetFolder(folderId);
    if (!folder || folder.experimentId !== experimentId) return problem(404, "Not Found", "Folder not found");

    await identityRepository.deleteDatasetFolder(folderId);
    await auditExperiment(user, experimentId, "dataset_folder.delete", { type: "dataset_folder", id: folderId });
    return new Response(null, { status: 204 });
  });
}
