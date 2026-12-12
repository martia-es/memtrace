"""Outbound adapter: reads a dataset from a local `.json` / `.jsonl` file."""

import hashlib
import json
from pathlib import Path
from typing import Iterable, Optional, Union

from memtrace.application.evaluation.dataset_sources import InMemoryDatasetSource
from memtrace.domain.evaluation import EvalItem
from memtrace.ports.outbound.evaluation import DatasetSource


class LocalFileDatasetSource(DatasetSource):
    """Reads a dataset from a local `.json` (list of rows) or `.jsonl` (one row per line) file.

    Each row is `{"input": ..., "expected_output"?: ..., "metadata"?: ...}` — no MemTrace
    dependency, no network.
    """

    def __init__(self, path: Union[str, Path]):
        self._path = Path(path)
        self.version: Optional[str] = None
        """Content fingerprint (`sha256:<12 hex>`) of the file as last read: the same file content
        always has the same version, so two runs over an edited file are told apart."""

    def fetch(self) -> Iterable[EvalItem]:
        raw = self._path.read_bytes()
        self.version = "sha256:" + hashlib.sha256(raw).hexdigest()[:12]
        text = raw.decode("utf-8")
        if self._path.suffix.lower() == ".jsonl":
            rows = [json.loads(line) for line in text.splitlines() if line.strip()]
        else:
            rows = json.loads(text)
            if not isinstance(rows, list):
                raise ValueError(f"{self._path}: expected a JSON list of rows")
        return InMemoryDatasetSource(rows).fetch()
