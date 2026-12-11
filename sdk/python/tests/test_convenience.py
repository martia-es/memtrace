import asyncio

import pytest

import memtrace


def test_guardrail_traces_result_without_capturing_input(spans_capture):
    @memtrace.trace(type="guardrail", result=lambda outcome: {"blocked": outcome, "reason": "pii"})
    def check(message):
        return True

    with memtrace.turn("conversation-1", user_id="user-1") as turn:
        assert check("private@example.com") is True
    nodes = {s.name: s for s in spans_capture.get_finished_spans()}
    assert turn.trace_id == format(nodes["conversation_turn"].context.trace_id, "032x")
    assert nodes["check"].parent.span_id == nodes["conversation_turn"].context.span_id
    assert nodes["guardrail.blocked"].attributes["guardrail.check"] == "pii"
    assert "private@example.com" not in str([dict(s.attributes) for s in nodes.values()])


@pytest.mark.asyncio
async def test_retriever_records_returned_documents_and_preserves_return(spans_capture):
    class Doc:
        pass

    memtrace.register_document_adapter(Doc, lambda _: {"id": "doc", "text": "relevant text"})
    docs = [Doc()]

    @memtrace.trace(type="retriever")
    async def search():
        await asyncio.sleep(0)
        return docs

    assert await search() is docs
    (span,) = [s for s in spans_capture.get_finished_spans() if s.name == "search"]
    assert span.attributes["memtrace.retriever.documents"] == 1
    assert "relevant text" in span.attributes["memtrace.retriever.chunks"]


def test_unknown_documents_only_record_count_and_extractor_failure_does_not_break_return(spans):
    docs = [object()]

    @memtrace.trace(type="retriever")
    def unknown():
        return docs

    @memtrace.trace(type="guardrail", result=lambda _: 1 / 0)
    def failing_extractor():
        return True

    assert unknown() is docs
    assert failing_extractor() is True
    span = next(s for s in spans.get_finished_spans() if s.name == "unknown")
    assert span.attributes["memtrace.retriever.documents"] == 1
    assert "memtrace.retriever.chunks" not in span.attributes


@pytest.mark.asyncio
async def test_concurrent_turns_keep_isolated_traces(spans):
    @memtrace.trace
    async def work(session_id):
        with memtrace.turn(session_id) as turn:
            await asyncio.sleep(0)
            return turn.trace_id

    ids = await asyncio.gather(work("a"), work("b"))
    assert ids[0] != ids[1]
    turns = [s for s in spans.get_finished_spans() if s.name == "conversation_turn"]
    assert {s.attributes["gen_ai.conversation.id"] for s in turns} == {"a", "b"}


def test_disabled_tracing_does_not_change_results(monkeypatch):
    memtrace.shutdown()
    monkeypatch.setenv("MEMTRACE_ENABLED", "false")
    try:
        with memtrace.turn("s") as turn:
            assert memtrace.trace(lambda: True)() is True
        assert turn.trace_id is None
    finally:
        memtrace.shutdown()
