import random
import sys
from itertools import islice
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import pytest
from generate_traffic import (
    CITIES,
    AllExhausted,
    Pool,
    Summary,
    conversations,
    hard_conversation,
    is_retriable,
    questions,
    send,
)


def run(
    statuses: list[int], max_retries: int = 5, urls: list[str] | None = None
) -> tuple[Summary, list[float], list[str]]:
    calls = iter(statuses)
    waits: list[float] = []
    used: list[str] = []
    summary = Summary()

    def post(url: str, _question: str) -> int:
        used.append(url)
        return next(calls)

    send(
        post,
        "¿Qué tiempo hace?",
        pool=Pool(urls or ["a"]),
        max_retries=max_retries,
        backoff=30,
        sleep=waits.append,
        summary=summary,
    )
    return summary, waits, used


def test_questions_are_varied_and_reproducible():
    first = list(islice(questions(random.Random(1)), 200))
    again = list(islice(questions(random.Random(1)), 200))
    assert first == again
    assert len(set(first)) > 40
    assert any("{" in q for q in first) is False
    multi = [q for q in first if sum(c in q for c in CITIES) >= 2]
    assert multi, "debe haber preguntas con varias ciudades"


def test_retriable_statuses():
    assert is_retriable(429) and is_retriable(500) and is_retriable(599)
    assert not is_retriable(400) and not is_retriable(422)


def test_success_does_not_retry():
    summary, waits, _ = run([200])
    assert (summary.ok, summary.retries, summary.failed) == (1, 0, 0)
    assert waits == []


def test_429_is_retried_with_growing_wait():
    summary, waits, _ = run([429, 200])
    assert (summary.ok, summary.retries, summary.failed) == (1, 1, 0)
    assert waits == [30]


def test_non_retriable_error_is_recorded_without_retry():
    summary, waits, _ = run([422])
    assert (summary.ok, summary.retries, summary.failed) == (0, 0, 1)
    assert waits == []


def test_gives_up_after_max_retries():
    summary, _waits, _ = run([429, 500, 429], max_retries=2, urls=["a", "b", "c"])
    assert (summary.ok, summary.retries, summary.failed) == (0, 2, 1)


def test_rotates_to_next_assistant_when_one_is_exhausted():
    summary, waits, used = run([429, 429, 200], urls=["a", "b"])
    assert used == ["a", "a", "b"]
    assert (summary.ok, summary.rotations, summary.failed) == (1, 1, 0)
    assert waits == [30]  # espera tras el primer fallo; al rotar no espera


def test_success_resets_failure_count():
    pool = Pool(["a", "b"])
    assert pool.failure() is False
    pool.success()
    assert pool.failure() is False and pool.current == "a"


def test_all_exhausted_stops():
    pool = Pool(["a"], exhausted_after=1)
    with pytest.raises(AllExhausted):
        pool.failure()


def test_default_profile_is_easy_single_messages():
    convs = list(islice(conversations(random.Random(3), 0.0), 100))
    assert all(len(c) == 1 for c in convs)
    assert convs == [[q] for q in islice(questions(random.Random(3)), 100)]


def test_hard_profile_has_all_kinds_and_no_placeholders():
    rng = random.Random(5)
    convs = [hard_conversation(rng) for _ in range(600)]
    assert any(len(c) >= 3 for c in convs), "debe haber conversaciones de varios turnos"
    flat = [m for c in convs for m in c]
    assert not any("{" in m for m in flat)
    assert any(len(m) > 1000 for m in flat), "debe haber algún mensaje enorme"
    assert any("ignor" in m.lower() for m in flat)
    assert any("@" in m for m in flat)
    assert any(" días" in m or "2019" in m for m in flat)
    assert any("Atlantis" in m or "Zzyzx" in m for m in flat)


def test_hard_ratio_is_respected():
    reference = random.Random(9)
    reference.random()  # el generador gasta un número para decidir si la conversación es difícil
    assert next(conversations(random.Random(9), 1.0)) == hard_conversation(reference)
    convs = list(islice(conversations(random.Random(9), 0.7), 1000))
    multi_turn = sum(1 for c in convs if len(c) > 1)  # solo salen del perfil difícil
    assert 150 < multi_turn < 300
