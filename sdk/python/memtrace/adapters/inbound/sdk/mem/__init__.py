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

from typing import Any, List, Mapping, Optional, Sequence

from memtrace.adapters.inbound.sdk.prompts import Draft
from memtrace.adapters.inbound.sdk.prompts import propose_fix as _propose_prompt_fix
from memtrace.application.mem.distill import distill_lesson
from memtrace.application.mem.lessons import fix_request, propose_lesson
from memtrace.application.mem.sources import InMemoryMemSource
from memtrace.domain.lesson import Finding, Lesson, LessonError, SavedLesson
from memtrace.ports.outbound.evaluation import LLMClient
from memtrace.ports.outbound.mem import MemSource, MemSourceError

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


def findings(
    *,
    since: Optional[str] = None,
    until: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
    source: Optional[MemSource] = None,
) -> List[Finding]:
    """The findings of the agent's last discovery run (ISO dates optionally narrow the range).

    `source` replaces MemTrace's API with any `MemSource` (e.g. `InMemoryMemSource` for tests or local use).
    """
    from memtrace.adapters.outbound.http.mem_source import HttpMemSource

    client = source or HttpMemSource(base_url, api_key, transport=transport)
    try:
        return client.findings(since=since, until=until)
    finally:
        client.close()


def distill(
    finding: Finding, llm: LLMClient, *, instructions: Optional[str] = None, model: Optional[str] = None
) -> Lesson:
    """Asks your `llm` for a short, reviewable lesson that would avoid `finding`. Raises `LessonError` if the answer is unusable."""
    return distill_lesson(finding, llm, instructions=instructions, model=model)


def save(
    lesson: Lesson,
    *,
    match: Optional[Mapping[str, Sequence[str]]] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
    source: Optional[MemSource] = None,
) -> SavedLesson:
    """Proposes `lesson` in MemTrace (state `proposed`). A person reviews it in MemTrace; only an approved lesson can ever reach the agent.

    `match` says when the lesson applies (``{"tools": ["search_flights"]}``, also ``errorCategories`` and ``intents``). It
    defaults to the tool where the finding breaks; when the finding has no tool (a silent failure or a model error), pass it.
    Raises `LessonError` without a trigger, and `MemSourceError` if MemTrace refuses (e.g. the finding already has a lesson).
    """
    from memtrace.adapters.outbound.http.mem_source import HttpMemSource

    client = source or HttpMemSource(base_url, api_key, transport=transport)
    try:
        return propose_lesson(client, lesson, match)
    finally:
        client.close()


def propose_fix(
    finding: Finding,
    name: str,
    llm: LLMClient,
    *,
    tag: Optional[str] = None,
    version: Optional[int] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
) -> Draft:
    """Distills `finding` and saves a **draft** of prompt `name` that applies the lesson (flow of ADR-072; a person publishes it).

    The draft keeps the finding's example traces as its origin, so the reviewer can open them.
    """
    case, guidance = fix_request(finding, distill_lesson(finding, llm, model=model))
    return _propose_prompt_fix(
        name,
        [case],
        llm,
        tag=tag,
        version=version,
        instructions=guidance,
        model=model,
        base_url=base_url,
        api_key=api_key,
        transport=transport,
    )
