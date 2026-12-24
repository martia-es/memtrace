import json
from pathlib import Path

import pytest

from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_client import OpenAIJudgeClient

SCENARIO = json.loads((Path(__file__).parents[2] / "conformance" / "eval" / "judges.json").read_text())


class _Client(evaluation.LLMClient):
    model = "m"

    def __init__(self, reply):
        self.reply = reply

    def complete(self, *, system, prompt, model=None):
        return self.reply


@pytest.mark.parametrize("case", SCENARIO["cases"])
def test_judge_scenarios(case):
    item = SCENARIO["item"]
    judge = getattr(evaluation.judges, case["judge"])(client=_Client(case["reply"]), **case["params"])

    def run():
        if case["judge"] == "ContextPrecision":
            return judge(input=item["input"], retrieved_chunks=SCENARIO["chunks"])[0]
        return judge(input=item["input"], output=item["output"], expected_output=item["expectedOutput"])

    if case.get("expectError"):
        with pytest.raises(ValueError):
            run()
        return
    s = run()
    assert {
        "name": s.name,
        "value": s.value,
        "dataType": s.data_type,
        "source": s.source,
        "comment": s.comment,
        "judgeModel": s.judge_model,
        "judgePromptHash": s.judge_prompt_hash,
    } == case["expect"]


def test_context_precision_without_chunks_gives_no_score():
    assert evaluation.judges.ContextPrecision(client=_Client(""))(input="q", retrieved_chunks=[]) == []


def test_openai_client_calls_the_configured_server(monkeypatch):
    httpx = pytest.importorskip("httpx")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_BASE_URL", raising=False)
    seen = []

    def handler(request):
        seen.append((str(request.url), json.loads(request.content)))
        return httpx.Response(200, json={"model": "served", "choices": [{"message": {"content": "hi"}}]})

    client = OpenAIJudgeClient(
        model="m", base_url="http://local/v1", http_client=httpx.Client(transport=httpx.MockTransport(handler))
    )
    reply = client.complete(system="s", prompt="p")
    assert (reply, reply.model) == ("hi", "served")
    messages = [{"role": "system", "content": "s"}, {"role": "user", "content": "p"}]
    assert seen == [("http://local/v1/chat/completions", {"model": "m", "messages": messages})]
    with pytest.raises(ValueError):
        OpenAIJudgeClient(model="m")
