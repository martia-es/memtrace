import type { ClickHouseClient } from "@clickhouse/client";
import type { ModelMatchStore } from "@/application/ports/model-match-store";
import type { ModelMatch } from "@/domain/model-quality";

/** Escribe `model_quality_match` (catálogo público, sin tenant). Lo usa solo el job del cruce; la API lee con `TraceRepository`. */
export class ClickHouseModelMatchStore implements ModelMatchStore {
  constructor(
    private readonly client: ClickHouseClient,
    private readonly database = "memtrace",
  ) {}

  async save(matches: ModelMatch[]): Promise<void> {
    await this.client.insert({
      table: `${this.database}.model_quality_match`,
      values: matches.map((m) => ({ ModelKey: m.modelKey, ExactName: m.exactName, CandidateNames: m.candidateNames })),
      format: "JSONEachRow",
    });
  }
}
