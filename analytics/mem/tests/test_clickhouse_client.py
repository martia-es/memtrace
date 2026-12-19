"""Lecturas del worker: sin `final=1` (supera el límite de memoria con trazas grandes) y con una fila por span."""

from datetime import UTC, datetime
from types import SimpleNamespace

from mem import main
from mem.clickhouse_client import ClickHouseClient

T0 = datetime(2026, 12, 18, tzinfo=UTC)


def span_row(span_id: str, trace: str = "t1", service: str = "svc", exp: str = "e1"):
    return (
        service, exp, trace, span_id, "", T0, "chat gpt", "chat", "", "", "", "OK", "",
        "", '[{"role":"user","content":"hola"}]', '[{"role":"assistant","content":"ok"}]',
        "conv", "rev", "prompt", 1, "gpt", {},
    )  # fmt: skip


class FakeClient:
    def __init__(self, rows):
        self.rows = rows
        self.calls = []

    def query(self, query, parameters=None, settings=None):
        self.calls.append((query, parameters, settings))
        return SimpleNamespace(result_rows=self.rows)


def test_reads_of_otel_traces_do_not_use_final():
    fake = FakeClient([span_row("s1")])
    ch = ClickHouseClient(fake)
    ch.fetch_pending_traces(10, 10, 7)
    ch.fetch_traces([("svc", "e1", "t1")])
    assert fake.calls
    for _query, _params, settings in fake.calls:
        assert not settings or "final" not in settings


def test_fetch_traces_keeps_one_row_per_span_identity():
    # s1 llegó dos veces sin fusionar (ADR-099): cuenta una sola vez
    fake = FakeClient([span_row("s1"), span_row("s1"), span_row("s2")])
    traces = ClickHouseClient(fake).fetch_traces([("svc", "e1", "t1")])
    assert [s.span_id for s in traces[0].spans] == ["s1", "s2"]


def test_same_span_id_in_another_tenant_is_not_a_duplicate():
    rows = [span_row("s1", exp="e1"), span_row("s1", exp="e2")]
    fake = FakeClient(rows)
    traces = ClickHouseClient(fake).fetch_traces(
        [("svc", "e1", "t1"), ("svc", "e2", "t1")]
    )
    assert sorted(t.key[1] for t in traces) == ["e1", "e2"]
    assert all(len(t.spans) == 1 for t in traces)


def test_pending_traces_skips_excluded_keys_and_overfetches():
    keys = [("svc", "e1", f"t{i}") for i in range(5)]
    fake = FakeClient(keys)
    skipped = {keys[0], keys[1]}
    got = ClickHouseClient(fake).fetch_pending_traces(3, 10, 7, exclude=skipped)
    assert got == keys[2:5]
    assert fake.calls[0][1]["limit"] == 5  # 3 pedidas + 2 excluidas


class FlakyClient:
    """fetch_traces falla si la tanda incluye la traza mala; solo las buenas se pueden leer."""

    def __init__(self, bad):
        self.bad = bad

    def fetch_traces(self, keys):
        if self.bad in keys:
            raise RuntimeError("Memory limit exceeded")
        return []

    def fetch_signals(self, keys):
        return {}


def test_failed_batch_is_retried_one_by_one_and_bad_trace_is_skipped():
    keys = [("svc", "e1", "good1"), ("svc", "e1", "bad"), ("svc", "e1", "good2")]
    skipped: set = set()
    main.build_or_skip(FlakyClient(("svc", "e1", "bad")), keys, skipped)
    assert skipped == {("svc", "e1", "bad")}


def test_healthy_batch_skips_nothing():
    skipped: set = set()
    main.build_or_skip(FlakyClient(("x", "y", "z")), [("svc", "e1", "t")], skipped)
    assert skipped == set()
