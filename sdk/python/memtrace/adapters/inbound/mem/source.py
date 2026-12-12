"""The `MemSource` a `mem` call uses: the given one, or MemTrace's API."""

from contextlib import contextmanager
from typing import Any, Iterator, Optional

from memtrace.ports.outbound.mem import MemSource


@contextmanager
def open_source(
    source: Optional[MemSource], base_url: Optional[str], api_key: Optional[str], transport: Optional[Any]
) -> Iterator[MemSource]:
    """Yields `source` or an HTTP one, and closes it afterwards."""
    from memtrace.adapters.outbound.http.mem_source import HttpMemSource

    client = source or HttpMemSource(base_url, api_key, transport=transport)
    try:
        yield client
    finally:
        client.close()
