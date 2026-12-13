"""Acceso a ClickHouse para el worker de sincronización de precios (ADR-025).

Igual que la pieza 4 (API de consulta), este worker es el único que conoce el esquema
de `model_pricing` para su propio caso de uso; nada de SQL disperso fuera de aquí.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime

import clickhouse_connect
from clickhouse_connect.driver.client import Client


@dataclass
class PricingRow:
    model_id: str
    provider: str
    input_price_per_token: float
    output_price_per_token: float
    source: str
    updated_at: datetime


class ClickHouseClient:
    def __init__(self, client: Client, database: str = "memtrace") -> None:
        self._client = client
        self._db = database

    @classmethod
    def from_env(cls) -> ClickHouseClient:
        client = clickhouse_connect.get_client(
            host=os.environ["CLICKHOUSE_HOST"],
            port=int(os.environ.get("CLICKHOUSE_PORT", "8123")),
            username=os.environ.get("CLICKHOUSE_USER", "default"),
            password=os.environ["CLICKHOUSE_PASSWORD"],
            database=os.environ.get("CLICKHOUSE_DATABASE", "memtrace"),
        )
        return cls(client, database=os.environ.get("CLICKHOUSE_DATABASE", "memtrace"))

    def upsert_pricing(self, rows: list[PricingRow]) -> None:
        """Inserta una nueva versión de cada fila; ReplacingMergeTree(UpdatedAt) deduplica por ModelId en el merge."""
        if not rows:
            return
        data = [
            [
                r.model_id,
                r.provider,
                r.input_price_per_token,
                r.output_price_per_token,
                r.source,
                r.updated_at,
            ]
            for r in rows
        ]
        self._client.insert(
            f"{self._db}.model_pricing",
            data,
            column_names=[
                "ModelId",
                "Provider",
                "InputPricePerToken",
                "OutputPricePerToken",
                "Source",
                "UpdatedAt",
            ],
        )

    def refresh_price_lookup(self) -> None:
        """Deja al día los precios que ClickHouse consulta al insertar cada span (migración 022)."""
        self._client.command(f"INSERT INTO {self._db}.model_price_lookup SELECT * FROM {self._db}.model_price_lookup_source")

    def fill_missing_costs(self) -> int:
        """Pone coste a los spans que llegaron antes de que su modelo estuviera en el catálogo (ADR-025).

        Solo toca spans sin coste: uno ya escrito conserva el precio de su momento.
        """
        cost = "memtrace_span_cost(Operation, ResponseModel, RequestModel, InputTokens, OutputTokens)"
        pending = f"CostUsd IS NULL AND Operation = 'chat' AND {cost} IS NOT NULL"
        count = int(self._client.query(f"SELECT count() FROM {self._db}.otel_traces WHERE {pending}").result_rows[0][0])
        if count:
            hours = self._client.query(
                f"SELECT ServiceName, ExperimentId, toStartOfHour(toDateTime(Timestamp)) AS Hour FROM {self._db}.otel_traces "
                f"WHERE {pending} GROUP BY ServiceName, ExperimentId, Hour"
            ).result_rows
            self._client.command(
                f"ALTER TABLE {self._db}.otel_traces UPDATE CostUsd = {cost} WHERE {pending}",
                settings={"allow_nondeterministic_mutations": 1, "mutations_sync": 1},
            )
            # los totales por hora de esos spans hay que recalcularlos (ADR-106)
            self._client.insert(f"{self._db}.overview_dirty_hours", hours, column_names=["ServiceName", "ExperimentId", "Hour"])
        return count
