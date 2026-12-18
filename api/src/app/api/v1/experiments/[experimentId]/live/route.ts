import { getLiveFeed } from "@/dependency-container";
import { requireExperimentRead } from "@/adapters/inbound/http/auth-context";
import { liveStreamResponse } from "@/adapters/inbound/http/live-stream";

export const dynamic = "force-dynamic";

/** Avisos «hay datos nuevos» por SSE (ADR-109). Mismos permisos que leer el experimento. */
export async function GET(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  const { experimentId } = await context.params;
  const access = await requireExperimentRead(experimentId);
  if (access instanceof Response) return access;
  return liveStreamResponse(request, getLiveFeed(), access.scope);
}
