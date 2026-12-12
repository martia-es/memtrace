"""Documents returned by a retrieval step, and the adapters for custom document types."""

from collections.abc import Mapping
from typing import Any, Callable, Dict, Optional, Sequence

from memtrace.ports.inbound.tracing import Tracing, get_tracing

_document_adapters: Dict[type, Callable[[Any], Any]] = {}


def register_document_adapter(document_type: type, adapter: Callable[[Any], Any]) -> None:
    """Register a converter for a custom document type, returning a supported document mapping."""
    _document_adapters[document_type] = adapter


def as_documents(value: Any) -> Optional[list]:
    """`value` as a list of supported documents, or `None` if it is not one."""
    # Never consume generators or reinterpret an arbitrary object as a collection of documents.
    if not isinstance(value, (list, tuple)):
        return None
    docs = []
    for item in value:
        adapter = next((fn for cls, fn in _document_adapters.items() if isinstance(item, cls)), None)
        if adapter is not None:
            item = adapter(item)
        if isinstance(item, Mapping) and not any(key in item for key in ("text", "content", "page_content")):
            return None
        if not (isinstance(item, (str, Mapping)) or hasattr(item, "page_content")):
            return None
        docs.append(item)
    return docs


def record_retrieved_chunks(documents: Sequence[Any], *, service: Optional[Tracing] = None) -> None:
    """Records the chunks a retrieval step returned on the current span (use inside a `retriever` step). Never raises.

    `documents`: strings, dicts (`text`, `id`?, `source`?, `score`?) or LangChain-like documents
    (`page_content` + `metadata`). The list order is the rank. The chunk text is exported only when
    content capture is enabled; the count is always recorded.
    """
    (service or get_tracing()).record_retrieved_chunks(documents)
