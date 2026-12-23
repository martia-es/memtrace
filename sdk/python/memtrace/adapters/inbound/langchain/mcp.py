"""Keeps the MCP server name on the tools `langchain-mcp-adapters` creates (ADR-053).

The adapter knows the server when it builds each tool but does not keep it. LangChain hands a tool's
`metadata` to the callbacks, so the handler can read it from there.
"""

import functools
import logging
from typing import Any

from memtrace.adapters.inbound.shared.patching import patch_once

logger = logging.getLogger("memtrace")

SERVER_KEY = "memtrace_mcp_server"


def _wrap(original: Any) -> Any:
    @functools.wraps(original)
    def convert(*args: Any, **kwargs: Any) -> Any:
        tool = original(*args, **kwargs)
        server = kwargs.get("server_name")
        if server:
            tool.metadata = {**(tool.metadata or {}), SERVER_KEY: server}
        return tool

    return convert


def instrument_mcp_adapters() -> None:
    """Does nothing if `langchain-mcp-adapters` is not installed. Safe to call more than once."""
    try:
        from langchain_mcp_adapters import tools
    except ImportError:
        return
    if patch_once(tools, "convert_mcp_tool_to_langchain_tool", _wrap):
        logger.info("[MemTrace] LangChain MCP tools will carry their server name")
