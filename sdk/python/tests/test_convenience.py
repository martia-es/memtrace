import asyncio

import pytest

import memtrace


def test_turn_guardrail_and_retrieval_preserve_hierarchy_and_privacy(spans_capture):
    with memtrace.turn("conversation-1", user_id="user-1") as turn:
        with memtrace.guardrail() as guard:
            assert guard.check("pii", lambda value: True, "private@example.com")
        with memtrace.retrieval("search") as retrieval:
            retrieval.record([{"id": "doc", "text": "relevant text"}])
    nodes = {s.name: s for s in spans_capture.get_finished_spans()}
    assert turn.trace_id == format(nodes["conversation_turn"].context.trace_id, "032x")
    assert nodes["input_guardrail"].parent.span_id == nodes["conversation_turn"].context.span_id
    assert nodes["guardrail.pii"].parent.span_id == nodes["input_guardrail"].context.span_id
    assert nodes["guardrail.blocked"].attributes["guardrail.check"] == "pii"
    assert nodes["search"].attributes["memtrace.retriever.documents"] == 1
    assert all(s.attributes.get("gen_ai.conversation.id") == "conversation-1" for s in nodes.values())
    assert "private@example.com" not in str([dict(s.attributes) for s in nodes.values()])


@pytest.mark.asyncio
async def test_async_check_propagates_error_and_turns_are_isolated(spans):
    async def work(session_id):
        with memtrace.turn(session_id) as turn:
            await asyncio.sleep(0)
            with memtrace.guardrail() as guard:

                async def check():
                    await asyncio.sleep(0)
                    return False

                assert not await guard.acheck("safe", check)
            return turn.trace_id

    ids = await asyncio.gather(work("a"), work("b"))
    assert ids[0] != ids[1]
    turns = [s for s in spans.get_finished_spans() if s.name == "conversation_turn"]
    assert {s.attributes["gen_ai.conversation.id"] for s in turns} == {"a", "b"}
    with pytest.raises(ValueError, match="failed"):
        with memtrace.guardrail() as guard:
            guard.check("error", lambda: (_ for _ in ()).throw(ValueError("failed")))


def test_disabled_tracing_does_not_change_results(monkeypatch):
    memtrace.shutdown()
    monkeypatch.setenv("MEMTRACE_ENABLED", "false")
    try:
        with memtrace.turn("s") as turn:
            with memtrace.guardrail() as guard:
                assert guard.check("test", lambda: True)
        assert turn.trace_id is None
    finally:
        memtrace.shutdown()
