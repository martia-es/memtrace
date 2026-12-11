"""`RuntimeGuard`: what the framework hooks share (see ADR-103).

A framework adapter (LangChain middleware, OpenAI Agents tools) only translates the framework's own objects into two
calls: `check_tool_call` before a tool runs and `scan_output` on what a tool or the model produced. The decisions,
the recording and the limits live here, so every framework behaves the same.
"""

import logging
from typing import Any, Callable, Iterable, Mapping, Optional, Tuple

from memtrace.application.security import detectors
from memtrace.application.security.policy import ToolPolicy
from memtrace.application.security.recorder import record
from memtrace.application.tracing_service import TracingService
from memtrace.domain.security import Verdict

logger = logging.getLogger("memtrace")

_DETECTORS: Mapping[str, Callable[[str], Verdict]] = {
    "secret_leak": detectors.secret_leak,
    "pii_leak": detectors.pii_leak,
}


class RuntimeGuard:
    """Applies a tool policy and the output detectors on behalf of a framework hook.

    `detectors` names the checks run on every tool result and model answer (`secret_leak`, `pii_leak`); they only
    report, never block. `system_prompt` (and optionally its `canary`) also checks the model's answer for a leak of it.
    A tool call is blocked only when `policy` is in `enforce` mode and an `error` rule is broken.
    """

    def __init__(
        self,
        *,
        policy: Optional[ToolPolicy] = None,
        detectors: Iterable[str] = ("secret_leak", "pii_leak"),
        system_prompt: Optional[str] = None,
        canary: Optional[str] = None,
        service: Callable[[], Optional[TracingService]] = lambda: None,
    ):
        names = tuple(detectors)
        unknown = [n for n in names if n not in _DETECTORS]
        if unknown:
            raise ValueError(f"unknown detector {unknown[0]!r}; choose from {sorted(_DETECTORS)}")
        self.policy = policy
        self._detectors: Tuple[Callable[[str], Verdict], ...] = tuple(_DETECTORS[n] for n in names)
        self._system_prompt = system_prompt
        self._canary = canary
        self._service = service
        for detector in self._detectors:  # fail now, not on the first user request, if an extra is missing
            detector("")

    def check_tool_call(self, tool: str, arguments: Optional[Mapping[str, Any]] = None) -> Optional[str]:
        """Message for the model if the call must not run, else None. Never raises."""
        if self.policy is None:
            return None
        try:
            verdict = self.policy.check(tool, arguments)
        except Exception:  # a broken rule must not take the agent down
            logger.warning("[MemTrace] tool policy failed for %s", tool, exc_info=True)
            return None
        if verdict.blocked and verdict.error:
            return f"Tool call blocked by security policy: {verdict.reason}"
        return None

    def scan_output(self, text: Any, *, model: bool = False) -> Tuple[Verdict, ...]:
        """Runs the detectors on a tool result (or, with `model=True`, on an answer of the model) and records detections."""
        if not isinstance(text, str) or not text:
            return ()
        found = []
        checks = [d for d in self._detectors]
        if model and self._system_prompt:
            checks.append(
                lambda value: detectors.system_prompt_leak(
                    value, self._system_prompt or "", threshold=0.3, canary=self._canary
                )
            )
        for check in checks:
            try:
                verdict = check(text)
            except Exception:
                logger.warning("[MemTrace] security detector failed", exc_info=True)
                continue
            record(self._service(), verdict)
            if verdict.detected:
                found.append(verdict)
        return tuple(found)
