import { requireDatasetWrite } from "@/adapters/inbound/http/dataset-write-access";
import { identityGuard } from "@/adapters/inbound/http/identity-guard";
import { parseJsonOrThrow } from "@/adapters/inbound/http/identity-schemas";
import { toDatasetItemsListResponse } from "@/adapters/inbound/http/mappers";
import { json } from "@/adapters/inbound/http/problem";
import { acceptGeneratedItemsBody } from "@/adapters/inbound/http/schemas";
import { getDatasetGeneration } from "@/dependency-container";

export const dynamic = "force-dynamic";

/** Guarda las propuestas aceptadas como UNA versión nueva, marcadas como sintéticas (ADR-111). */
export async function POST(request: Request, context: { params: Promise<{ experimentId: string; datasetId: string }> }) {
  return identityGuard(async () => {
    const access = await requireDatasetWrite(await context.params);
    if (access instanceof Response) return access;
    const body = await parseJsonOrThrow(acceptGeneratedItemsBody, request);
    const { added, version } = await getDatasetGeneration().accept(access.organizationId, access.datasetId, access.user.id, {
      items: body.items.map((i) => ({ input: i.input, expectedOutput: i.expectedOutput ?? null })),
      seedItemIds: body.seedItemIds,
    });
    return json(toDatasetItemsListResponse(added, version ?? undefined), 201);
  });
}
