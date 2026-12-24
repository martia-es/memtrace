import { auditExperiment } from "@/adapters/inbound/http/audit-context";
import { requireDatasetWrite } from "@/adapters/inbound/http/dataset-write-access";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { json } from "@/adapters/inbound/http/problem";
import { limitExpensive } from "@/adapters/inbound/http/rate-limit";
import { generateDatasetItemsBody } from "@/adapters/inbound/http/schemas";
import { getDatasetGeneration } from "@/dependency-container";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ experimentId: string; datasetId: string }> };

/** Qué modelo recibiría los items (para avisarlo antes de enviar). Sin URL ni clave. */
export async function GET(_request: Request, context: Context) {
  return identityGuard(async () => {
    const access = await requireDatasetWrite(await context.params);
    if (access instanceof Response) return access;
    const settings = await getDatasetGeneration().getSettings(access.organizationId);
    return json({ configured: settings.configured, model: settings.model, provider: settings.baseUrl ? new URL(settings.baseUrl).host : null });
  });
}

/** Propone ejemplos similares a los items elegidos (ADR-111). No guarda nada. */
export async function POST(request: Request, context: Context) {
  return identityGuard(async () => {
    const params = await context.params;
    const access = await requireDatasetWrite(params);
    if (access instanceof Response) return access;
    const limited = await limitExpensive(access.user.id);
    if (limited) return limited;
    const body = await parseJsonOrThrow(generateDatasetItemsBody, request);
    const result = await getDatasetGeneration().generate(access.organizationId, access.datasetId, { itemIds: body.itemIds, count: body.count, instruction: body.instruction || null });
    await auditExperiment(access.user, params.experimentId, "dataset.generate", { type: "dataset", id: access.datasetId }, "best-effort", { seeds: body.itemIds.length, drafts: result.drafts.length, model: result.model });
    return json(result);
  });
}
