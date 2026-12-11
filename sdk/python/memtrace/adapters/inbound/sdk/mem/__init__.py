"""Mem: turn the recurring failures MemTrace found into lessons and prompt fixes, with **your** LLM (phase 2.2).

    from memtrace import mem

    finding = mem.findings()[0]                                  # a rule that explains a recurring failure
    lesson = mem.distill(finding, llm)                           # one reviewable instruction, written by your LLM
    saved = mem.save(lesson)                                     # proposed in MemTrace: a person reviews and approves it
    draft = mem.propose_fix(finding, "weather-system", llm)      # or a prompt draft for a person to review (ADR-072)

MemTrace never sees your provider key: `llm` is anything with ``complete(system=..., prompt=..., model=...)``. The model
receives the finding only (rule, counts, decisive step, normalized error), never a trace. Nothing is applied or published.
Pass `source=` (a `MemSource`, e.g. `InMemoryMemSource`) to work without MemTrace's API.
Needs `pip install 'memtrace-ai[eval]'`, `MEMTRACE_API_URL` (with the experiment id) and `MEMTRACE_API_KEY`.
"""

from memtrace.adapters.inbound.sdk.mem.api import (
    Finding,
    Lesson,
    LessonError,
    MemSourceError,
    SavedLesson,
    distill,
    findings,
    propose_fix,
    save,
)
from memtrace.application.mem_sources import InMemoryMemSource
from memtrace.ports.outbound.mem import MemSource

__all__ = [
    "findings",
    "distill",
    "save",
    "propose_fix",
    "Finding",
    "Lesson",
    "LessonError",
    "MemSourceError",
    "SavedLesson",
    "MemSource",
    "InMemoryMemSource",
]
