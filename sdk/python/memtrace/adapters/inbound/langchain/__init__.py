from memtrace.adapters.inbound.langchain.auto import enable_langchain_instrumentation
from memtrace.adapters.inbound.langchain.callback import MemTraceCallbackHandler
from memtrace.adapters.inbound.langchain.mcp import instrument_mcp_adapters
from memtrace.adapters.inbound.langchain.prompt_middleware import prompt_middleware

instrument_mcp_adapters()  # before the user loads any MCP tool

__all__ = ["MemTraceCallbackHandler", "enable_langchain_instrumentation", "prompt_middleware"]
