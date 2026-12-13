import type { ClickHouseClient } from "@clickhouse/client";
import { describe, expect, it } from "vitest";
import { ClickHouseTraceRepository } from "@/adapters/outbound/clickhouse/clickhouse-trace-repository";

const DAY = 24 * 60 * 60 * 1000;
const SCOPE = { serviceName: "bot", experimentId: "exp-1" };

/** Cliente falso: responde a la tabla de fechas con `bounds` y anota los parámetros del resto de consultas. */
function fakeClient(bounds: { found: number; startMs: number; endMs: number }) {
  const spanQueries: Record<string, unknown>[] = [];
  const client = {
    query: async ({ query, query_params }: { query: string; query_params: Record<string, unknown> }) => {
      if (query.includes("conversation_time_range")) return { json: async () => [bounds] };
      spanQueries.push(query_params);
      return { json: async () => [] };
    },
  } as unknown as ClickHouseClient;
  return { repo: new ClickHouseTraceRepository(client), spanQueries };
}

describe("conversation queries search only the dates of the conversation", () => {
  const toMs = 1_800_000_000_000;

  it("narrows the search to the recorded dates", async () => {
    const { repo, spanQueries } = fakeClient({ found: 1, startMs: toMs - 5000, endMs: toMs - 1000 });
    await repo.getConversationTraceIds(SCOPE, ["c1"], toMs);
    expect(spanQueries[0]).toMatchObject({ fromMs: toMs - 5000, toMs: toMs - 999 });
  });

  it("searches the whole retention when a conversation has no dates", async () => {
    const { repo, spanQueries } = fakeClient({ found: 1, startMs: toMs - 5000, endMs: toMs - 1000 });
    await repo.getConversationTraceIds(SCOPE, ["c1", "c2"], toMs);
    expect(spanQueries[0]).toMatchObject({ fromMs: toMs - 365 * DAY, toMs: toMs + DAY });
  });
});
