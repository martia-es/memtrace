"""Maps what OpenTelemetry's LangChain instrumentor emits to MemTrace's attributes."""

from typing import Any, Dict, Mapping

from memtrace.adapters.inbound.langchain.mcp import SERVER_KEY
from memtrace.application.tracing.span_normalization import SpanNormalizer, fill_missing
from memtrace.domain import semconv as sc

# the instrumentor copies the tool's metadata under this prefix
_SERVER = f"traceloop.association.properties.{SERVER_KEY}"


class LangChainSpanNormalizer(SpanNormalizer):
    def normalize(self, attributes: Mapping[str, Any]) -> Dict[str, Any]:
        return fill_missing(attributes, {sc.MEMTRACE_MCP_SERVER: attributes.get(_SERVER)})
