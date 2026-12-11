"""Local tracing diagnostics. Counts describe export batches, not collector persistence."""

from threading import Lock
from typing import Optional, TypedDict


class TracingStatus(TypedDict):
    state: str
    export_successes: int
    export_failures: int
    last_error: Optional[str]


class TracingDiagnostics:
    def __init__(self) -> None:
        self._lock = Lock()
        self._state = "not_initialized"
        self._successes = 0
        self._failures = 0
        self._last_error: Optional[str] = None

    def set_state(self, state: str, error: Optional[str] = None) -> None:
        with self._lock:
            self._state = state
            if error is not None:
                self._last_error = error

    def record_export(self, success: bool, error: str = "export_failed") -> None:
        with self._lock:
            if success:
                self._successes += 1
            else:
                self._failures += 1
                self._last_error = error

    def snapshot(self) -> TracingStatus:
        with self._lock:
            return {
                "state": self._state,
                "export_successes": self._successes,
                "export_failures": self._failures,
                "last_error": self._last_error,
            }
