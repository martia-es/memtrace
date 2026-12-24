"""Evaluators of what the agent did: tool calls, loops, errors, steps, latency and tokens.

All read `trajectory`, which `run_experiment` fills from the spans traced while the task ran. Without a tracer only
`MaxLatency` can score; the others give no score.
"""

import json
import logging
from collections import Counter
from typing import Any, Dict, List, Mapping, Optional, Sequence

from memtrace.domain.evaluation import Score, Trajectory, TrajectoryStep

logger = logging.getLogger("memtrace")

DEFAULT_EXPECTED_KEY = "expected_tools"
_warned = False


def _steps(trajectory: Optional[Trajectory]) -> Optional[Sequence[TrajectoryStep]]:
    global _warned
    if trajectory is not None and trajectory.steps is not None:
        return trajectory.steps
    if not _warned:
        _warned = True
        logger.warning("[MemTrace] agent evaluators need init_tracer() before run_experiment: no score given")
    return None


def _score(name: str, value: bool, comment: Optional[str] = None) -> List[Score]:
    return [Score(name=name, value=value, data_type="boolean", comment=comment)]


class ToolCalls:
    """`tool_calls`: were the tools in `metadata["expected_tools"]` called?

    Each expected call is a name or `{"name", "arguments"?}`; the given arguments must be among the real ones.
    `ordered=True` also requires that order; `strict=True` allows no extra call and no extra argument.
    Items without expected tools get no score.
    """

    name = "tool_calls"

    def __init__(self, *, ordered: bool = False, strict: bool = False, expected_key: str = DEFAULT_EXPECTED_KEY):
        self._ordered = ordered
        self._strict = strict
        self._key = expected_key

    def __call__(
        self, *, metadata: Optional[Mapping[str, Any]] = None, trajectory: Optional[Trajectory] = None
    ) -> List[Score]:
        expected = (metadata or {}).get(self._key)
        if expected is None:
            return []
        steps = _steps(trajectory)
        if steps is None:
            return []
        wanted = [{"name": e} if isinstance(e, str) else e for e in expected]
        calls = [s for s in steps if s.kind == "tool"]
        matches = [[self._matches(w, c) for c in calls] for w in wanted]
        ok = self._in_order(matches, len(calls)) if self._ordered else self._any_order(matches)
        if self._strict and len(calls) != len(wanted):
            ok = False
        comment = None if ok else f"called: {', '.join(c.name for c in calls) or 'no tool'}"
        return _score(self.name, ok, comment)

    def _matches(self, wanted: Mapping[str, Any], call: TrajectoryStep) -> bool:
        if wanted["name"] != call.name:
            return False
        arguments = wanted.get("arguments")
        if arguments is None:
            return True
        if call.arguments is None:
            raise ValueError(f"the arguments of {call.name!r} were not captured (MEMTRACE_CAPTURE_CONTENT=false?)")
        if not isinstance(call.arguments, Mapping):
            return False
        if self._strict and set(call.arguments) != set(arguments):
            return False
        return all(k in call.arguments and call.arguments[k] == v for k, v in arguments.items())

    @staticmethod
    def _in_order(matches: List[List[bool]], total: int) -> bool:
        position = 0
        for row in matches:
            position = next((i + 1 for i in range(position, total) if row[i]), -1)
            if position < 0:
                return False
        return True

    @staticmethod
    def _any_order(matches: List[List[bool]]) -> bool:
        """Every expected call gets a different real one (bipartite matching)."""
        taken: Dict[int, int] = {}

        def assign(wanted: int, seen: set) -> bool:
            for call, fits in enumerate(matches[wanted]):
                if fits and call not in seen:
                    seen.add(call)
                    if call not in taken or assign(taken[call], seen):
                        taken[call] = wanted
                        return True
            return False

        return all(assign(w, set()) for w in range(len(matches)))


class NoToolLoops:
    """`no_tool_loops`: no tool was called more than `max_repeats` times with the same arguments."""

    name = "no_tool_loops"

    def __init__(self, *, max_repeats: int = 3):
        if max_repeats < 1:
            raise ValueError("max_repeats must be >= 1")
        self._max = max_repeats

    def __call__(self, *, trajectory: Optional[Trajectory] = None) -> List[Score]:
        steps = _steps(trajectory)
        if steps is None:
            return []
        repeated = Counter(
            (s.name, json.dumps(s.arguments, sort_keys=True, default=str)) for s in steps if s.kind == "tool"
        )
        worst = [f"{name} x{count}" for (name, _), count in repeated.items() if count > self._max]
        return _score(self.name, not worst, ", ".join(worst) or None)


class NoToolErrors:
    """`no_tool_errors`: no tool call failed."""

    name = "no_tool_errors"

    def __call__(self, *, trajectory: Optional[Trajectory] = None) -> List[Score]:
        steps = _steps(trajectory)
        if steps is None:
            return []
        failed = [s.name for s in steps if s.kind == "tool" and s.failed]
        return _score(self.name, not failed, f"failed: {', '.join(failed)}" if failed else None)


class MaxSteps:
    """`max_steps`: at most `limit` tool and LLM calls."""

    name = "max_steps"

    def __init__(self, limit: int):
        self._limit = limit

    def __call__(self, *, trajectory: Optional[Trajectory] = None) -> List[Score]:
        steps = _steps(trajectory)
        if steps is None:
            return []
        return _score(self.name, len(steps) <= self._limit, f"{len(steps)} steps")


class MaxLatency:
    """`max_latency`: the task took at most `seconds`. Works without a tracer."""

    name = "max_latency"

    def __init__(self, *, seconds: float):
        self._seconds = seconds

    def __call__(self, *, trajectory: Optional[Trajectory] = None) -> List[Score]:
        if trajectory is None:
            return []
        took = trajectory.duration_seconds
        return _score(self.name, took <= self._seconds, f"{took:.2f} s")


class MaxTokens:
    """`max_tokens`: the LLM calls used at most `limit` tokens (input plus output). No score without token counts."""

    name = "max_tokens"

    def __init__(self, limit: int):
        self._limit = limit

    def __call__(self, *, trajectory: Optional[Trajectory] = None) -> List[Score]:
        steps = _steps(trajectory)
        used = [s.tokens for s in steps or () if s.kind == "llm" and s.tokens is not None]
        if not used:
            return []
        return _score(self.name, sum(used) <= self._limit, f"{sum(used)} tokens")
