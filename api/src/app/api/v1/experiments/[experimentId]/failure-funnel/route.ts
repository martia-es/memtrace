import { z } from "zod";
import { requirePermission } from "@/adapters/inbound/http/auth-context";
import type { FailureFunnelResponse } from "@/adapters/inbound/http/contract";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { json } from "@/adapters/inbound/http/problem";
import { parseOrThrow, queryToObject, timeRangeShape } from "@/adapters/inbound/http/schemas";
import { getFailureFunnel } from "@/dependency-container";

export const dynamic = "force-dynamic";

const funnelQuery = z.object({ ...timeRangeShape });

/** Cuántos fallos del periodo se revisaron, llegaron a un dataset y se corrigieron (M12). */
export async function GET(request: Request, context: { params: Promise<{ experimentId: string }> }) {
  return identityGuard(async () => {
    const { experimentId } = await context.params;
    const ctx = await requirePermission(experimentId, "experiment:read");
    if (ctx instanceof Response) return ctx;

    const { from, to } = parseOrThrow(funnelQuery, queryToObject(new URL(request.url).searchParams));
    const funnel = await getFailureFunnel().get(ctx.scope, { from, to });
    const body: FailureFunnelResponse = {
      ...funnel,
      items: funnel.items.map(({ startTimeUs, ...item }) => ({ ...item, input: item.input?.slice(0, 200) ?? null, startTime: new Date(startTimeUs / 1000).toISOString() })),
    };
    return json(body);
  });
}
