from typing import Any, Optional, Sequence

from memtrace.ports.inbound.tracing import Tracing, get_tracing


def record_retrieved_chunks(documents: Sequence[Any], *, service: Optional[Tracing] = None) -> None:
    """Records the chunks a retrieval step returned on the current span (use inside a `retriever` step). Never raises.

    `documents`: strings, dicts (`text`, `id`?, `source`?, `score`?) or LangChain-like documents
    (`page_content` + `metadata`). The list order is the rank. The chunk text is exported only when
    content capture is enabled; the count is always recorded.
    """
    (service or get_tracing()).record_retrieved_chunks(documents)
