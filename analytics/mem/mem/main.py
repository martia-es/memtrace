"""Entrypoint del CronJob de Mem (Fase 2.0, Observar): construye o recalcula los episodios de las trazas recientes.

No llama a ningún LLM. Cada pasada:
  1. toma las trazas cerradas (sin spans nuevos hace MEM_SETTLE_MINUTES) que aún no tienen episodio de la versión actual;
  2. recalcula las que ya tenían episodio pero recibieron después feedback o una puntuación;
  3. escribe una fila por traza en `mem_episodes` (la última escritura gana).
"""

from __future__ import annotations

import logging
import os
import sys

from mem.clickhouse_client import ClickHouseClient, TraceKey
from mem.episode import Episode, TraceSignals, build_episode

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("mem")

BATCH_SIZE = int(os.environ.get("MEM_BATCH_SIZE", "500"))
SETTLE_MINUTES = int(os.environ.get("MEM_SETTLE_MINUTES", "10"))
LOOKBACK_DAYS = int(os.environ.get("MEM_LOOKBACK_DAYS", "7"))
MAX_BATCHES = int(
    os.environ.get("MEM_MAX_BATCHES", "20")
)  # tope por pasada: un atraso grande se come en varias


def build_episodes(ch: ClickHouseClient, keys: list[TraceKey]) -> list[Episode]:
    """Lee las trazas pedidas y construye sus episodios."""
    traces = ch.fetch_traces(keys)
    signals = ch.fetch_signals([t.key for t in traces])
    episodes = []
    for t in traces:
        service, experiment, trace_id = t.key
        ep = build_episode(
            trace_id,
            service,
            experiment,
            t.spans,
            signals.get(t.key, TraceSignals()),
            conversation_id=t.conversation_id,
            revision=t.revision,
            prompt_name=t.prompt_name,
            prompt_version=t.prompt_version,
            model=t.model,
        )
        if ep is not None:
            episodes.append(ep)
    return episodes


def build_or_skip(
    ch: ClickHouseClient, keys: list[TraceKey], skipped: set[TraceKey]
) -> list[Episode]:
    """Construye los episodios de una tanda. Si la tanda falla, lo reintenta traza a traza y salta (y anota) las que no se pueden leer.

    Una traza que no se puede leer no debe bloquear los episodios de los demás agentes.
    """
    try:
        return build_episodes(ch, keys)
    except Exception:
        logger.exception(
            "Falló la lectura de una tanda de %d trazas: se reintenta una a una",
            len(keys),
        )
    episodes: list[Episode] = []
    for key in keys:
        try:
            episodes += build_episodes(ch, [key])
        except Exception:
            skipped.add(key)
            logger.warning("Traza saltada (no se pudo leer): %s", key, exc_info=True)
    return episodes


def run() -> tuple[int, int]:
    """Devuelve (episodios escritos, trazas saltadas)."""
    ch = ClickHouseClient.from_env()
    written = 0
    skipped: set[TraceKey] = set()
    for _ in range(MAX_BATCHES):
        keys = ch.fetch_pending_traces(
            BATCH_SIZE, SETTLE_MINUTES, LOOKBACK_DAYS, exclude=skipped
        )
        keys += [
            k
            for k in ch.fetch_stale_traces(BATCH_SIZE, LOOKBACK_DAYS)
            if k not in keys and k not in skipped
        ]
        if not keys:
            break
        episodes = build_or_skip(ch, keys, skipped)
        ch.insert_episodes(episodes)
        written += len(episodes)
        logger.info(
            "Episodios escritos en esta tanda: %d (trazas pedidas: %d)",
            len(episodes),
            len(keys),
        )
        if len(keys) < BATCH_SIZE:
            break
    if skipped:
        logger.warning("Trazas saltadas en esta pasada: %d", len(skipped))
    logger.info("Pasada completa: %d episodios.", written)
    return written, len(skipped)


if __name__ == "__main__":
    _, skipped_count = run()
    sys.exit(
        1 if skipped_count else 0
    )  # distinto de 0: hubo trazas que no se pudieron leer
