from typing import Any, Dict, List

import httpx
import pytest

from memtrace.adapters.outbound.http.lesson_client import HttpLessonClient
from memtrace.application.lessons.reader import LessonReader

ITEM = {"id": "l1", "version": 2, "title": "City", "guidance": "Ask for the city first.", "match": {}}


def reader(handler: Any, clock: List[float], stamped: List[Dict[str, Any]]) -> LessonReader:
    client = HttpLessonClient("http://api/v1/experiments/e1", "k", transport=httpx.MockTransport(handler))
    return LessonReader(client, environment="dev", annotate=lambda a: stamped.append(dict(a)), clock=lambda: clock[0])


def test_reads_the_rules_of_the_environment_and_stamps_the_trace() -> None:
    seen: List[httpx.Request] = []
    stamped: List[Dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"items": [ITEM]})

    lessons = reader(handler, [0.0], stamped)
    assert lessons.get(tools=["a", "b"]).text == "- Ask for the city first."
    lessons.get(tools=["b", "a"])
    assert len(seen) == 1
    assert seen[0].url.params["environment"] == "dev"
    assert seen[0].url.params.get_list("tool") == ["a", "b"]
    assert stamped[0] == {"memtrace.lessons": "l1@2"}


def test_keeps_the_last_known_rules_when_memtrace_fails(caplog: pytest.LogCaptureFixture) -> None:
    clock = [0.0]
    answers = [httpx.Response(200, json={"items": [ITEM]}), httpx.Response(500)]
    lessons = reader(lambda _: answers.pop(0), clock, [])
    lessons.get()
    clock[0] = 61.0
    assert lessons.get().items[0].id == "l1"
    assert "Could not load the lessons" in caplog.text


def test_returns_nothing_instead_of_failing() -> None:
    def down(_: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down")

    assert reader(down, [0.0], []).get().text == ""
    assert LessonReader(None, environment="dev").get().text == ""


TOKEN = "mto_" + "a" * 40


def test_a_tried_rule_is_asked_for_with_the_token_never_cached_and_marked() -> None:
    seen: List[httpx.Request] = []
    stamped: List[Dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"items": [ITEM]})

    client = HttpLessonClient("http://api/v1/experiments/e1", "k", transport=httpx.MockTransport(handler))
    lessons = LessonReader(client, environment="dev", annotate=lambda a: stamped.append(dict(a)), override=lambda: TOKEN)
    lessons.get()
    lessons.get()
    assert [r.url.params["override"] for r in seen] == [TOKEN, TOKEN]
    assert stamped[0] == {"memtrace.playground": True, "memtrace.lessons": "l1@2"}
