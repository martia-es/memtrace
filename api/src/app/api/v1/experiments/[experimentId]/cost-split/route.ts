import { z } from "zod";
import { toCostSplitResponse } from "@/adapters/inbound/http/cost-split-mappers";
import { requirePermission } from "@/adapters/inbound/http/auth-context";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { parseOrThrow, queryToObject, timeRangeShape } from "@/adapters/inbound/http/schemas";
import { getCostSplit } from "@/dependency-container";
import { COST_SPLIT_GROUPS } from "@/domain/cost-split";

export const dynamic = "force-dynamic";

const costSplitQuery = z.object({ ...timeRangeShape, groupBy: z.enum(COST_SPLIT_GROUPS) });

/**
 * Gasto en modelos del agente repartido por usuario, versión de prompt o entorno. Son datos del agente, así que exige leer
 * el experimento; un `org_admin` no lee datos.
 */
export async function GET(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requirePermission(experimentId, "experiment:read");
    if (ctx instanceof Response) return ctx;
    const { from, to, groupBy } = parseOrThrow(costSplitQuery, queryToObject(new URL(request.url).searchParams));
    return json(toCostSplitResponse(await getCostSplit().split(ctx.scope, { groupBy, from, to })));
  });
}
