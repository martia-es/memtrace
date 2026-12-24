import json
from pathlib import Path

import jsonschema
import pytest

from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_embeddings import OpenAIEmbeddingClient

SCENARIO = Path(__file__).parents[2] / "conformance" / "eval" / "deterministic.json"


class _Vectors(evaluation.EmbeddingClient):
    def __init__(self, vectors):
        self.vectors = vectors

    def embed(self, *, texts):
        return self.vectors


def _build(case):
    params = case.get("params", {})
    return {
        "isJson": lambda: evaluation.IsJson(),
        "jsonSchema": lambda: evaluation.JsonSchema(params["schema"]),
        "regexMatch": lambda: evaluation.RegexMatch(params["pattern"]),
        "numericClose": lambda: evaluation.NumericClose(**params),
        "similarity": lambda: evaluation.Similarity(client=_Vectors(params["vectors"])),
    }[case["evaluator"]]()


@pytest.mark.parametrize("case", json.loads(SCENARIO.read_text())["cases"])
def test_deterministic_scenarios(case):
    result = evaluation.run_experiment(
        data=[{"input": "q", "expected_output": case.get("expectedOutput")}],
        task=lambda *, item: case["output"],
        evaluators=[_build(case)],
        name="c",
        sink=None,
    )
    assert [s.value for s in result.items[0].scores] == case["expect"]


def test_invalid_configuration_is_rejected():
    with pytest.raises(ValueError):
        evaluation.NumericClose(tolerance=-1)
    with pytest.raises(jsonschema.SchemaError):
        evaluation.JsonSchema({"type": "nope"})


def test_json_schema_without_the_package_says_what_to_install(monkeypatch):
    monkeypatch.setitem(__import__("sys").modules, "jsonschema.validators", None)
    with pytest.raises(ImportError, match=r"memtrace-ai\[eval\]"):
        evaluation.JsonSchema({})


def test_openai_client_orders_vectors_and_calls_the_configured_server(monkeypatch):
    httpx = pytest.importorskip("httpx")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_BASE_URL", raising=False)
    seen = []

    def handler(request):
        seen.append((str(request.url), request.headers.get("authorization"), json.loads(request.content)))
        return httpx.Response(200, json={"data": [{"index": 1, "embedding": [2]}, {"index": 0, "embedding": [1]}]})

    client = OpenAIEmbeddingClient(
        base_url="http://local/v1/", model="m", http_client=httpx.Client(transport=httpx.MockTransport(handler))
    )
    assert client.embed(texts=["a", "b"]) == [[1], [2]]
    assert seen == [("http://local/v1/embeddings", None, {"model": "m", "input": ["a", "b"]})]
    with pytest.raises(ValueError):
        OpenAIEmbeddingClient()
