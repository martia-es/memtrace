import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import import_agent_traces as m

NOW = 1_800_000_000 * 10**9
DAY = 86400 * 10**9


def exgentic_row(session="s1", n=3, parent="aaaaaaaaaaaaaaaa"):
    return {
        "session_id": session,
        "benchmark": "appworld",
        "harness": "claude_code",
        "score": 0.5,
        "status": "unfinished",
        "spans": [
            {
                "span_id": f"{i:016x}",
                "parent_span_id": parent,
                "name": "chat x",
                "kind": "SPAN_KIND_CLIENT",
                "start_time": f"2026-04-12T07:2{i}:00+00:00",
                "end_time": f"2026-04-12T07:2{i}:30.5+00:00",
                "status": {"code": 1, "message": ""},
                "attributes": {
                    "gen_ai.operation.name": "chat",
                    "gen_ai.usage.input_tokens": 7,
                    "error.type": None,
                },
                "resource_attributes": {"service.name": "original"},
            }
            for i in range(n)
        ],
    }


def test_to_ns_and_format():
    assert m.to_ns("1970-01-01T00:00:01.5+00:00") == 1_500_000_000
    assert m.to_ns("1970-01-01T00:00:01Z") == 10**9
    assert m.to_ns(123) == 123
    assert m.fmt_ts(10**9 + 5) == "1970-01-01 00:00:01.000000005"


def test_attrs_are_strings_and_nulls_dropped():
    assert m.as_attrs({"a": 1, "b": None, "c": ["x"], "d": "t"}) == {
        "a": "1",
        "c": '["x"]',
        "d": "t",
    }


def test_exgentic_without_root_gets_one_that_the_spans_already_point_to():
    run = m.exgentic_run(exgentic_row())
    rows = m.span_rows(run, "exgentic-v2", "pub-exgentic-v2-appworld", "exp-1", 0)
    assert len(rows) == 4
    root = next(r for r in rows if r["ParentSpanId"] == "")
    assert root["SpanId"] == "aaaaaaaaaaaaaaaa"
    assert {r["ParentSpanId"] for r in rows if r is not root} == {"aaaaaaaaaaaaaaaa"}
    assert root["SpanAttributes"]["memtrace.step_type"] == "agent"
    assert root["SpanAttributes"]["dataset.score"] == "0.5"
    assert len({r["TraceId"] for r in rows}) == 1
    llm = next(r for r in rows if r is not root)
    assert llm["SpanAttributes"]["memtrace.step_type"] == "llm"
    assert "error.type" not in llm["SpanAttributes"]
    assert llm["SpanAttributes"]["gen_ai.conversation.id"] == "s1"
    assert llm["ResourceAttributes"]["memtrace.experiment_id"] == "exp-1"
    assert llm["ResourceAttributes"]["service.name"] == "pub-exgentic-v2-appworld"
    assert root["Duration"] >= max(r["Duration"] for r in rows if r is not root)


def test_spans_without_parents_hang_from_a_new_root():
    row = exgentic_row()
    for s in row["spans"]:
        del s["parent_span_id"]
    rows = m.span_rows(m.exgentic_run(row), "exgentic-v1", "svc", "e", 0)
    roots = [r for r in rows if r["ParentSpanId"] == ""]
    assert len(roots) == 1
    assert {r["ParentSpanId"] for r in rows if r["ParentSpanId"]} == {
        roots[0]["SpanId"]
    }


def test_existing_single_root_is_kept():
    row = {
        "trace_id": "0xabc",
        "run_id": "job",
        "spans": [
            {
                "span_id": "0x01",
                "parent_span_id": None,
                "name": "agent",
                "kind": "INTERNAL",
                "start_time": 100,
                "end_time": 200,
                "status": {"code": "OK", "description": None},
                "attributes": {"openinference.span.kind": "AGENT", "tool.name": None},
            },
            {
                "span_id": "0x02",
                "parent_span_id": "0x01",
                "name": "llm",
                "kind": "INTERNAL",
                "start_time": 110,
                "end_time": 150,
                "status": {"code": "ERROR", "description": "boom"},
                "attributes": {
                    "openinference.span.kind": "LLM",
                    "llm.token_count.prompt": "12",
                    "llm.token_count.completion": "0",
                },
            },
        ],
    }
    rows = m.span_rows(m.smoltrace_run(row), "smoltrace", "svc", "e", 0)
    assert [r["SpanId"] for r in rows] == ["01", "02"]
    assert rows[1]["ParentSpanId"] == "01"
    assert (
        rows[1]["StatusCode"] == "STATUS_CODE_ERROR"
        and rows[1]["StatusMessage"] == "boom"
    )
    assert rows[1]["SpanAttributes"]["gen_ai.usage.input_tokens"] == "12"
    assert "gen_ai.usage.output_tokens" not in rows[1]["SpanAttributes"]
    assert rows[0]["SpanAttributes"]["memtrace.step_type"] == "agent"
    assert rows[1]["SpanKind"] == "SPAN_KIND_INTERNAL"


def test_placement_short_range_keeps_distances_and_ends_before_now():
    starts = [NOW - 400 * DAY, NOW - 399 * DAY, NOW - 398 * DAY]
    shift = m.placement(starts, NOW)
    moved = [s + shift(s) for s in starts]
    assert moved[1] - moved[0] == DAY and moved[2] - moved[1] == DAY
    assert moved[-1] < NOW and moved[-1] >= NOW - m.MARGIN_NS - 1


def test_placement_long_range_is_squeezed_in_order_inside_the_window():
    starts = [NOW - 300 * DAY, NOW - 200 * DAY, NOW - 100 * DAY]
    shift = m.placement(starts, NOW)
    moved = [s + shift(s) for s in starts]
    assert all(isinstance(shift(s), int) for s in starts)  # fmt_ts no admite decimales
    assert moved == sorted(moved)
    assert moved[0] >= NOW - 29 * DAY
    assert moved[-1] <= NOW - m.MARGIN_NS + 1


def test_slug_and_quote():
    assert m.slug("τ²-bench Retail") == "bench-retail"
    assert m.q("o'brien") == "'o''brien'"
