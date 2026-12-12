"""`findings`: what the agent's last discovery run explained."""

from typing import Any, List, Optional

from memtrace.adapters.inbound.mem.source import open_source
from memtrace.domain.lesson import Finding
from memtrace.ports.outbound.mem import MemSource


def findings(
    *,
    since: Optional[str] = None,
    until: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
    source: Optional[MemSource] = None,
) -> List[Finding]:
    """The findings of the agent's last discovery run (ISO dates optionally narrow the range).

    `source` replaces MemTrace's API with any `MemSource` (e.g. `InMemoryMemSource` for tests or local use).
    """
    with open_source(source, base_url, api_key, transport) as client:
        return client.findings(since=since, until=until)
