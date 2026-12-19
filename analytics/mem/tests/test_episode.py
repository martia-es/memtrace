import json
from dataclasses import replace
from datetime import datetime, timedelta, timezone

from mem.episode import (
    EPISODE_VERSION,
    SpanRow,
    TraceSignals,
    build_episode,
    decisive_span,
    messages_text,
    normalise_error,
    safe_attributes,
)

T0 = datetime(2026, 11, 1, 10, 0, tzinfo=timezone.utc)


def span(
    i,
    *,
    op="chat",
    parent="root",
    tool="",
    args="",
    status="STATUS_CODE_UNSET",
    msg="",
    exc="",
    inp="",
    out="",
):
    return SpanRow(
        span_id=f"s{i}",
        parent_span_id=parent,
        timestamp=T0 + timedelta(seconds=i),
        name=f"{op} x",
        operation=op,
        tool_name=tool,
        tool_args=args,
        tool_result="",
        status_code=status,
        status_message=msg,
        exception_type=exc,
        input_messages=inp,
        output_messages=out,
    )


def user(text):
    return json.dumps([{"role": "user", "parts": [{"type": "text", "content": text}]}])


def assistant(text):
    return json.dumps(
        [{"role": "assistant", "parts": [{"type": "text", "content": text}]}]
    )


def build(spans, signals=TraceSignals()):
    return build_episode("t1", "svc", "exp", spans, signals)


def test_ok_episode_has_goal_answer_and_ordered_steps():
    ep = build(
        [
            span(1, inp=user("Weather in Rome?")),
            span(2, op="execute_tool", tool="get_forecast", args='{"city":"Rome"}'),
            span(3, out=assistant("Sunny, 21C")),
        ]
    )
    # sin ninguna señal (ni fallo ni éxito confirmado) no se puede decir «ok»
    assert ep.outcome == "unknown" and ep.value == 0.0 and ep.reasons == []
    assert ep.goal == "Weather in Rome?" and ep.answer == "Sunny, 21C"
    assert ep.steps == ["chat", "get_forecast", "chat"] and (ep.n_chat, ep.n_tools) == (
        2,
        1,
    )
    assert ep.decisive_span_id == ""


def test_error_in_tool_is_decisive_step_and_fails_the_episode():
    ep = build(
        [
            span(1, inp=user("Weather?")),
            span(
                2,
                op="execute_tool",
                tool="get_forecast",
                args='{"city":""}',
                status="STATUS_CODE_ERROR",
                msg="city must not be empty (id 4821)",
                exc="ValueError",
            ),
        ]
    )
    assert ep.outcome == "failed" and ep.reasons == ["error_span"]
    assert (ep.decisive_step, ep.decisive_exception) == ("get_forecast", "ValueError")
    assert ep.decisive_error == "city must not be empty (id N)"


def test_parent_that_inherits_error_is_not_the_decisive_step():
    spans = [
        span(1, op="invoke_agent", parent="", status="STATUS_CODE_ERROR", msg="boom"),
        span(2, op="chat", parent="s1", status="STATUS_CODE_ERROR", msg="boom"),
        span(
            3,
            op="execute_tool",
            parent="s2",
            tool="geocode",
            status="STATUS_CODE_ERROR",
            msg="not found",
        ),
    ]
    assert decisive_span(spans).span_id == "s3"


def test_repeated_identical_tool_call_is_a_loop_even_without_errors():
    call = dict(op="execute_tool", tool="search", args='{"q":"x"}')
    ep = build([span(1), span(2, **call), span(3, **call), span(4, **call)])
    assert ep.loop and "retry_loop" in ep.reasons and ep.outcome == "failed"


def test_repeated_model_error_is_a_loop_but_distinct_calls_are_not():
    ep = build(
        [span(i, status="STATUS_CODE_ERROR", msg=f"429 quota {i}") for i in range(1, 4)]
    )
    assert ep.loop
    varied = build(
        [
            span(1),
            span(2, op="execute_tool", tool="a", args="1"),
            span(3, op="execute_tool", tool="a", args="2"),
            span(4, op="execute_tool", tool="a", args="3"),
        ]
    )
    assert not varied.loop


def test_silent_failures_without_any_error_span_are_caught_by_user_and_evaluator_signals():
    spans = [span(1), span(2)]
    down = build(spans, TraceSignals(thumbs_down=1))
    assert (
        down.outcome == "failed"
        and down.reasons == ["thumbs_down"]
        and not down.has_error
    )
    ep = build(spans, TraceSignals(thumbs_down=1, eval_scores=(0.0,)))
    assert ep.outcome == "failed" and ep.reasons == ["eval_failed", "thumbs_down"]


def test_positive_signals_lower_the_value_and_offset_a_loop():
    call = dict(op="execute_tool", tool="s", args="1")
    ep = build(
        [span(1), span(2, **call), span(3, **call), span(4, **call)],
        TraceSignals(thumbs_up=1, eval_scores=(1.0,)),
    )
    assert ep.value == 0.3 and ep.outcome == "suspect"


def test_mixed_thumbs_cancel_out_but_are_noted():
    ep = build([span(1)], TraceSignals(thumbs_up=1, thumbs_down=1))
    assert ep.thumbs == 0 and ep.value == 0.0 and ep.reasons == ["thumbs_mixed"]


def test_trace_without_model_or_tool_steps_has_no_episode():
    assert build([span(1, op="invoke_agent", parent="")]) is None


def test_messages_text_accepts_plain_text_parts_and_content_formats():
    assert messages_text("hola", "user") == "hola"
    assert (
        messages_text(
            json.dumps(
                [
                    {"role": "user", "content": "a"},
                    {"role": "assistant", "content": "b"},
                ]
            ),
            "user",
        )
        == "a"
    )
    assert messages_text(user("x"), "assistant") == ""
    assert messages_text("[1, 2]", "user") == ""


def test_long_goal_is_truncated_and_version_is_exposed():
    ep = build([span(1, inp=user("a" * 2000))])
    assert len(ep.goal) == 500 and EPISODE_VERSION >= 1


def test_normalise_error_groups_numbers():
    assert normalise_error("status_code: 429, quota 17") == normalise_error(
        "status_code: 503, quota 99"
    )


def test_safe_attributes_keeps_context_and_drops_identifiers_content_and_long_values():
    kept = safe_attributes(
        {
            "user.lang": "es",
            "app.channel": "web",
            "deployment.environment": "prod",
            "enduser.id": "u-123",
            "user.email": "a@b.com",
            "session.id": "abc",
            "customer_name": "Ana",
            "api.key": "k",
            "gen_ai.input.messages": "hi",
            "memtrace.input": "x",
            "contact": "ana@example.com",
            "note": "x" * 65,
            "empty": "",
        }
    )
    assert kept == {
        "user.lang": "es",
        "app.channel": "web",
        "deployment.environment": "prod",
    }


def test_episode_keeps_root_attributes_and_the_tools_called_with_an_empty_argument():
    ep = build(
        [
            replace(
                span(1, op="invoke_agent", parent=""),
                attributes={"user.lang": "es", "enduser.id": "u1"},
            ),
            span(2, inp=user("Weather?")),
            span(3, op="execute_tool", tool="get_forecast", args='{"city":""}'),
            span(4, op="execute_tool", tool="geocode", args='{"city":"Rome"}'),
        ]
    )
    assert ep.attributes == {"user.lang": "es"} and ep.empty_arg_tools == [
        "get_forecast"
    ]


def with_agent_note(note, *, status="STATUS_CODE_UNSET", extra=None):
    root = replace(
        span(1, status=status, msg="boom" if status != "STATUS_CODE_UNSET" else ""),
        attributes={"memtrace.outcome": note} if note is not None else {},
    )
    return build([root], extra or TraceSignals())


def test_positive_evidence_without_failure_is_ok():
    assert build([span(1)], TraceSignals(thumbs_up=1)).outcome == "ok"
    assert build([span(1)], TraceSignals(eval_scores=(1.0,))).outcome == "ok"


def test_evidence_that_does_not_settle_anything_stays_unknown():
    assert build([span(1)], TraceSignals(eval_scores=(0.5,))).outcome == "unknown"
    mixed = build([span(1)], TraceSignals(thumbs_up=1, thumbs_down=1))
    assert mixed.outcome != "ok" and "thumbs_mixed" in mixed.reasons


def test_agent_note_failure_fails_the_episode():
    ep = with_agent_note("failure")
    assert (
        ep.outcome == "failed" and ep.reasons == ["agent_outcome"] and ep.value >= 0.6
    )


def test_agent_note_success_is_ok_and_ignores_case_and_spaces():
    ep = with_agent_note(" Success ")
    assert ep.outcome == "ok" and ep.reasons == ["agent_outcome"]


def test_invalid_agent_note_is_ignored():
    assert with_agent_note("maybe").outcome == "unknown"
    assert with_agent_note("").outcome == "unknown"


def test_agent_note_contradicted_by_other_signals_goes_to_a_person():
    for ep in (
        with_agent_note("success", status="STATUS_CODE_ERROR"),
        with_agent_note("success", extra=TraceSignals(thumbs_down=1)),
        with_agent_note("success", extra=TraceSignals(eval_scores=(0.0,))),
        with_agent_note("failure", extra=TraceSignals(thumbs_up=1)),
        with_agent_note("failure", extra=TraceSignals(eval_scores=(1.0,))),
    ):
        assert ep.outcome == "suspect" and "outcome_conflict" in ep.reasons


def test_agent_note_is_not_stored_as_an_attribute():
    root = replace(
        span(1),
        attributes={"memtrace.outcome": "failure", "user.lang": "es"},
    )
    assert build([root]).attributes == {"user.lang": "es"}
    assert safe_attributes({"memtrace.outcome": "success"}) == {}
    assert EPISODE_VERSION == 3
