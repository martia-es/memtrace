import json
from concurrent.futures import ThreadPoolExecutor
from contextvars import copy_context
from pathlib import Path

import pytest
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

import memtrace
from memtrace import evaluation

SCENARIO = json.loads((Path(__file__).parents[2] / "conformance" / "eval" / "agent.json").read_text())


def _build(case):
    p = case["params"]
    return {
        "toolCalls": lambda: evaluation.ToolCalls(**p),
        "noToolLoops": lambda: evaluation.NoToolLoops(**({"max_repeats": p["maxRepeats"]} if p else {})),
        "noToolErrors": lambda: evaluation.NoToolErrors(),
        "maxSteps": lambda: evaluation.MaxSteps(p["limit"]),
        "maxLatency": lambda: evaluation.MaxLatency(**p),
        "maxTokens": lambda: evaluation.MaxTokens(p["limit"]),
    }[case["evaluator"]]()


@pytest.mark.parametrize("case", SCENARIO["cases"])
def test_agent_scenarios(case):
    steps = case["steps"]
    trajectory = evaluation.Trajectory(
        duration_seconds=case["duration"],
        steps=None if steps is None else tuple(evaluation.TrajectoryStep(**s) for s in steps),
    )
    evaluator = _build(case)
    kwargs = {"trajectory": trajectory}
    if case["evaluator"] == "toolCalls" and "expectedTools" in case:
        kwargs["metadata"] = {"expected_tools": case["expectedTools"]}
    if case.get("expectError"):
        with pytest.raises(ValueError):
            evaluator(**kwargs)
        return
    assert [s.value for s in evaluator(**kwargs)] == case["expect"]


@pytest.fixture
def tracer():
    memtrace.shutdown()
    memtrace.init_tracer(service_name="agent-test", span_exporter=InMemorySpanExporter())
    yield
    memtrace.shutdown()


@memtrace.trace_step("get_weather", "tool")
def get_weather(city):
    return f"sunny in {city}"


@memtrace.trace_step("broken", "tool")
def broken():
    raise RuntimeError("boom")


def _capture(task, data):
    seen = {}

    class Spy:
        name = "spy"

        def __call__(self, *, input, trajectory):
            seen[input] = trajectory
            return []

    evaluation.run_experiment(data=data, task=task, evaluators=[Spy()], name="t", sink=None, max_workers=4)
    return seen


def test_traced_tools_llm_calls_and_errors_are_collected_per_item(tracer):
    def task(*, item):
        get_weather(city=item.input)
        with memtrace.trace_step_context("llm", "llm"):
            memtrace.trace_llm_call("openai", "gpt-4", input_tokens=7, output_tokens=3)
        try:
            broken()
        except RuntimeError:
            pass
        with ThreadPoolExecutor(1) as pool:  # a tool run from the agent's own thread
            pool.submit(copy_context().run, get_weather, "thread").result()
        return "ok"

    cities = [f"city{i}" for i in range(8)]
    seen = _capture(task, [{"input": c} for c in cities])
    for city in cities:
        steps = seen[city].steps
        assert [(s.kind, s.name) for s in steps] == [
            ("tool", "get_weather"),
            ("llm", "gpt-4"),
            ("tool", "broken"),
            ("tool", "get_weather"),
        ]
        assert steps[0].arguments == {"city": city}
        assert (steps[1].tokens, steps[2].failed) == (10, True)


def test_langchain_tools_are_collected(tracer):
    from langchain_core.tools import tool

    @tool
    def add(a: int, b: int) -> int:
        """Adds two numbers."""
        return a + b

    handler = memtrace.MemTraceCallbackHandler()

    def task(*, item):
        return add.invoke({"a": 1, "b": 2}, config={"callbacks": [handler]})

    # other tests may leave the auto-instrumentation partly on, which adds a second span for the same call
    step = next(s for s in _capture(task, [{"input": "x"}])["x"].steps if s.arguments)
    assert (step.name, step.arguments) == ("add", {"a": 1, "b": 2})


def test_without_tracer_only_latency_is_scored(monkeypatch):
    memtrace.shutdown()
    result = evaluation.run_experiment(
        data=[{"input": "q"}],
        task=lambda *, item: "a",
        evaluators=[evaluation.NoToolErrors(), evaluation.MaxLatency(seconds=60)],
        name="t",
        sink=None,
    )
    assert [s.name for s in result.items[0].scores] == ["max_latency"]


def test_arguments_wrapped_by_langchain_auto_instrumentation_are_unwrapped():
    from memtrace.application.evaluation.trajectory_capture import _arguments

    assert _arguments('{"input_str": "x", "inputs": {"a": 1}}') == {"a": 1}
    assert _arguments("not json") == "not json"
