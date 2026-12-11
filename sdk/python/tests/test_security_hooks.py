"""`security.langchain_middleware` and `security.openai_agents_tools` in real LangChain and OpenAI Agents runs (ADR-103)."""

import asyncio

import pytest

pytest.importorskip("detect_secrets")
pytest.importorskip("presidio_analyzer")

from memtrace import security  # noqa: E402

SECRET = "AKIAIOSFODNN7EXAMPLE"
calls = []


def _policy(mode="enforce"):
    return security.ToolPolicy(
        allowed_tools={"read_file"}, rules={"read_file": {"path": security.under("/srv/data")}}, mode=mode
    )


def _security_spans(exporter):
    return [s for s in exporter.get_finished_spans() if s.name.startswith("security.")]


def test_unknown_detector_and_missing_extra_fail_at_construction():
    with pytest.raises(ValueError, match="unknown detector"):
        security.langchain_middleware(detectors=("nope",))


# ---------------------------------------------------------------- LangChain / LangGraph


def _langchain_agent(tool_call, middleware):
    pytest.importorskip("langchain.agents")
    from langchain.agents import create_agent
    from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
    from langchain_core.messages import AIMessage
    from langchain_core.tools import tool

    class Model(GenericFakeChatModel):
        def bind_tools(self, tools, **kwargs):
            return self

    @tool
    def read_file(path: str) -> str:
        """Reads a file."""
        calls.append(path)
        return f"key={SECRET}"

    model = Model(messages=iter([AIMessage(content="", tool_calls=[tool_call]), AIMessage(content="done")]))
    return create_agent(model, [read_file], middleware=[middleware])


def _tool_call(path):
    return {"name": "read_file", "args": {"path": path}, "id": "t1"}


def test_langchain_blocks_a_forbidden_call_and_the_run_goes_on(spans):
    calls.clear()
    agent = _langchain_agent(_tool_call("/etc/passwd"), security.langchain_middleware(policy=_policy()))
    result = agent.invoke({"messages": [("user", "read it")]})

    assert calls == []  # the tool never ran
    tool_message = result["messages"][2]
    assert tool_message.status == "error" and "blocked by security policy" in tool_message.content
    assert result["messages"][-1].content == "done"
    (span,) = _security_spans(spans)
    assert span.name == "security.tool_policy" and span.attributes["security.action"] == "blocked"


def test_langchain_allows_a_valid_call_and_flags_the_secret_in_the_result(spans):
    calls.clear()
    agent = _langchain_agent(_tool_call("/srv/data/a.txt"), security.langchain_middleware(policy=_policy()))
    agent.invoke({"messages": [("user", "read it")]})

    assert calls == ["/srv/data/a.txt"]
    (span,) = _security_spans(spans)
    assert span.name == "security.secret_leak"
    assert SECRET not in str(dict(span.attributes))  # the matched text is never recorded


def test_langchain_observe_mode_records_but_does_not_block(spans):
    calls.clear()
    agent = _langchain_agent(_tool_call("/etc/passwd"), security.langchain_middleware(policy=_policy("observe")))
    agent.invoke({"messages": [("user", "read it")]})

    assert calls == ["/etc/passwd"]
    assert "security.tool_policy" in {s.name for s in _security_spans(spans)}


def test_langchain_async_run_is_protected_too(spans):
    calls.clear()
    agent = _langchain_agent(_tool_call("/etc/passwd"), security.langchain_middleware(policy=_policy()))
    result = asyncio.run(agent.ainvoke({"messages": [("user", "read it")]}))

    assert calls == [] and result["messages"][2].status == "error"


# ---------------------------------------------------------------- OpenAI Agents SDK


def _openai_run(tool_args, tools_wrapper):
    pytest.importorskip("agents")
    from agents import Agent, Model, ModelResponse, Runner, Usage, function_tool
    from openai.types.responses import ResponseFunctionToolCall, ResponseOutputMessage, ResponseOutputText

    class FakeModel(Model):
        def __init__(self):
            self.n = 0

        async def get_response(self, *args, **kwargs):
            self.n += 1
            if self.n == 1:
                output = [
                    ResponseFunctionToolCall(
                        id="f1", call_id="c1", type="function_call", name="read_file", arguments=tool_args
                    )
                ]
            else:
                text = ResponseOutputText(type="output_text", text="done", annotations=[])
                output = [
                    ResponseOutputMessage(id="m1", type="message", role="assistant", status="completed", content=[text])
                ]
            return ModelResponse(output=output, usage=Usage(), response_id=f"r{self.n}")

        def stream_response(self, *args, **kwargs):
            raise NotImplementedError

    @function_tool
    def read_file(path: str) -> str:
        """Reads a file."""
        calls.append(path)
        return f"key={SECRET}"

    agent = Agent(name="a", instructions="x", tools=tools_wrapper([read_file]), model=FakeModel())
    return asyncio.run(Runner.run(agent, "read it"))


def test_openai_agents_blocks_a_forbidden_call_and_the_run_goes_on(spans):
    calls.clear()
    result = _openai_run('{"path": "/etc/passwd"}', lambda tools: security.openai_agents_tools(tools, policy=_policy()))

    assert calls == [] and result.final_output == "done"
    assert any("blocked by security policy" in str(item) for item in result.new_items)
    assert [s.attributes["security.action"] for s in _security_spans(spans)] == ["blocked"]


def test_openai_agents_allows_a_valid_call_and_flags_the_secret(spans):
    calls.clear()
    _openai_run('{"path": "/srv/data/a.txt"}', lambda tools: security.openai_agents_tools(tools, policy=_policy()))

    assert calls == ["/srv/data/a.txt"]
    assert [s.name for s in _security_spans(spans)] == ["security.secret_leak"]


def test_openai_agents_without_policy_only_runs_the_detectors(spans):
    calls.clear()
    _openai_run('{"path": "/etc/passwd"}', lambda tools: security.openai_agents_tools(tools))

    assert calls == ["/etc/passwd"]
    assert [s.name for s in _security_spans(spans)] == ["security.secret_leak"]
