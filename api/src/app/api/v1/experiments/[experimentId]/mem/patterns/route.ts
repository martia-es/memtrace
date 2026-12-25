import { getHandlers } from "@/dependency-container";
import { requireExperimentAccess } from "@/adapters/inbound/http/auth-context";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  const { experimentId } = await context.params;
  const access = await requireExperimentAccess(experimentId, request);
  if (access instanceof Response) return access;
  return getHandlers().memPatterns(request, access.scope);
}
