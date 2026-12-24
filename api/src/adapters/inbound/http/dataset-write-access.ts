import type { User } from "@/domain/identity";
import { getIdentity } from "@/dependency-container";
import { requireUser } from "./auth-context";
import { problem } from "./problem";

/** Sesión + `dataset:write` + el dataset es de ese experimento. */
export async function requireDatasetWrite(params: { experimentId: string; datasetId: string }): Promise<{ user: User; datasetId: string; organizationId: string } | Response> {
  const user = await requireUser(params);
  if (user instanceof Response) return user;
  const { authorizationService, identityRepository } = getIdentity();
  if (!(await authorizationService.can(user.id, params.experimentId, "dataset:write"))) return problem(403, "Forbidden", "No access to this experiment");
  const [dataset, experiment] = await Promise.all([identityRepository.getDataset(params.datasetId), identityRepository.getExperiment(params.experimentId)]);
  if (!dataset || !experiment || dataset.experimentId !== params.experimentId) return problem(404, "Not Found", "Dataset not found");
  return { user, datasetId: dataset.id, organizationId: experiment.organizationId };
}
