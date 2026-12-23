import { requireUser } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { toDatasetDto } from "@/adapters/inbound/http/mappers";
import { json, problem } from "@/adapters/inbound/http/problem";
import { getIdentity } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** «<nombre> (copy)», o «(copy 2)», «(copy 3)»… si ya existe. */
function copyName(name: string, taken: Set<string>): string {
  let candidate = `${name} (copy)`;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name} (copy ${n})`;
  return candidate;
}

/**
 * Duplica un dataset (dashboard, sesión): crea uno nuevo con los items de la última versión, en la misma carpeta y con la misma
 * categoría. No copia runs ni versiones anteriores; el nuevo queda en v2.0 como cualquier alta de items. Requiere `dataset:write`.
 */
export async function POST(_request: Request, context: { params: Promise<{ experimentId: string; datasetId: string }> }) {
  return identityGuard(async () => {
    const { experimentId, datasetId } = await context.params;
    const user = await requireUser(await context.params);
    if (user instanceof Response) return user;

    const { authorizationService, identityRepository } = getIdentity();
    if (!(await authorizationService.can(user.id, experimentId, "dataset:write"))) {
      return problem(403, "Forbidden", "No access to this experiment");
    }
    const source = await identityRepository.getDataset(datasetId);
    if (!source || source.experimentId !== experimentId) return problem(404, "Not Found", "Dataset not found");

    const taken = new Set((await identityRepository.listDatasets(experimentId)).map((d) => d.name.toLowerCase()));
    const copy = await identityRepository.createDataset(experimentId, user.id, copyName(source.name, taken), source.category);
    if (source.folderId) await identityRepository.setDatasetFolder(copy.id, source.folderId);

    const latest = await identityRepository.getLatestDatasetVersion(datasetId);
    const items = latest ? await identityRepository.listDatasetItems(latest.id) : [];
    let version = await identityRepository.getLatestDatasetVersion(copy.id);
    if (items.length > 0) {
      version = await identityRepository.commitDatasetChanges(copy.id, user.id, {
        add: items.map((i) => ({ input: i.input, expectedOutput: i.expectedOutput, metadata: i.metadata })),
        update: [],
        remove: [],
      });
    }
    return json(toDatasetDto({ ...copy, folderId: source.folderId }, 0, 1, version?.major ?? 1, version?.minor ?? 0, null, [], { itemCount: items.length, createdAt: version?.createdAt ?? copy.createdAt }), 201);
  });
}
