"""Spans name the MCP server and the other agent they call (ADR-053)."""

import asyncio

import pytest

from tests.conftest import by_name

SERVER = "memtrace.mcp_server"
PEER = "memtrace.peer_agent"


def test_langchain_mcp_tool_keeps_its_server_and_a_local_tool_does_not(spans):
    pytest.importorskip("langchain_mcp_adapters")
    from langchain_core.tools import tool
    from langchain_mcp_adapters import tools as mcp_tools
    from mcp.types import Tool

    from memtrace.adapters.inbound.langchain import MemTraceCallbackHandler

    remote = mcp_tools.convert_mcp_tool_to_langchain_tool(
        None,
        Tool(name="forecast", description="d", inputSchema={"type": "object", "properties": {}}),
        connection={"transport": "stdio", "command": "x", "args": []},
        server_name="weather-mcp",
    )

    async def answer(*args, **kwargs):
        return "sunny", None

    remote.coroutine = answer

    @tool
    def local_time() -> str:
        """Time."""
        return "now"

    async def run():
        config = {"callbacks": [MemTraceCallbackHandler()]}
        await remote.ainvoke({}, config=config)
        await local_time.ainvoke({}, config=config)

    asyncio.run(run())
    assert by_name(spans, "forecast").attributes[SERVER] == "weather-mcp"
    assert SERVER not in by_name(spans, "local_time").attributes


def test_langchain_sub_agent_is_named_and_the_root_agent_is_not(spans):
    from memtrace.adapters.inbound.langchain import MemTraceCallbackHandler

    handler = MemTraceCallbackHandler()
    handler.on_chain_start({}, {}, run_id=1, metadata={"lc_agent_name": "support"}, name="support")
    handler.on_chain_start({}, {}, run_id=2, parent_run_id=1, metadata={"lc_agent_name": "support"}, name="model")
    handler.on_chain_start({}, {}, run_id=3, parent_run_id=2, metadata={"lc_agent_name": "billing"}, name="billing")
    handler.on_chain_start({}, {}, run_id=4, parent_run_id=3, metadata={}, name="step")
    for run_id in (4, 3, 2, 1):
        handler.on_chain_end({}, run_id=run_id)

    assert by_name(spans, "billing").attributes[PEER] == "billing"
    for name in ("support", "model", "step"):
        assert PEER not in by_name(spans, name).attributes


def test_pydantic_ai_agent_used_as_a_tool_is_named_on_the_tool_span(spans):
    pytest.importorskip("pydantic_ai")
    from pydantic_ai import Agent
    from pydantic_ai.models.test import TestModel

    import memtrace

    memtrace.enable_pydantic_ai_instrumentation()
    billing = Agent(TestModel(), name="billing")
    support = Agent(TestModel(), name="support")

    @support.tool_plain
    async def ask_billing() -> str:
        return (await billing.run("how much?")).output

    asyncio.run(support.run("hi"))
    stamped = [s for s in spans.get_finished_spans() if PEER in s.attributes]
    assert [(s.attributes[PEER], s.attributes["gen_ai.tool.name"]) for s in stamped] == [("billing", "ask_billing")]


def test_a2a_message_gets_its_own_span_named_from_the_agent_card(spans):
    from memtrace.adapters.inbound.a2a import client as a2a

    async def original(self, request):
        yield "one"
        yield "two"

    class Client:
        class _card:
            name = "billing-remote"

    async def run():
        return [e async for e in a2a._wrap(original)(Client(), "hi")]

    assert asyncio.run(run()) == ["one", "two"]
    span = by_name(spans, "a2a: billing-remote")
    assert span.attributes[PEER] == "billing-remote"
    assert span.attributes["memtrace.step_type"] == "agent"


def test_auto_instrumented_langchain_tool_spans_get_the_server_name():
    from memtrace.adapters.inbound.langchain.normalization import LangChainSpanNormalizer

    normalize = LangChainSpanNormalizer().normalize
    assert normalize({"traceloop.association.properties.memtrace_mcp_server": "weather-mcp"}) == {SERVER: "weather-mcp"}
    assert normalize({"gen_ai.tool.name": "local"}) == {}


def test_openai_agents_names_agents_used_as_tools_and_handoffs(spans):
    pytest.importorskip("agents")
    from agents import tracing as sdk_tracing

    from memtrace.adapters.inbound.openai_agents.callback import MemTraceTracingProcessor

    processor = MemTraceTracingProcessor()

    class _Span:
        def __init__(self, span_id, parent_id, data):
            self.trace_id, self.span_id, self.parent_id, self.span_data, self.error = "t", span_id, parent_id, data, None

    root = _Span("a", None, sdk_tracing.AgentSpanData(name="support"))
    tool = _Span("b", "a", sdk_tracing.FunctionSpanData(name="ask_billing", input="", output=""))
    sub = _Span("c", "b", sdk_tracing.AgentSpanData(name="billing"))
    handoff = _Span("d", "a", sdk_tracing.HandoffSpanData(from_agent="support", to_agent="refunds"))
    for span in (root, tool, sub):
        processor.on_span_start(span)
    for span in (sub, tool):
        processor.on_span_end(span)
    processor.on_span_start(handoff)
    processor.on_span_end(handoff)
    processor.on_span_end(root)

    assert by_name(spans, "billing").attributes[PEER] == "billing"
    assert by_name(spans, "handoff: support -> refunds").attributes[PEER] == "refunds"
    assert PEER not in by_name(spans, "support").attributes
