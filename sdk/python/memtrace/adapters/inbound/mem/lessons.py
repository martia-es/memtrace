"""`distill` a finding into a lesson with your LLM and `save` it as a proposal."""

from typing import Any, Mapping, Optional, Sequence

from memtrace.adapters.inbound.mem.source import open_source
from memtrace.application.mem.distill import distill_lesson
from memtrace.application.mem.lessons import propose_lesson
from memtrace.domain.lesson import Finding, Lesson, SavedLesson
from memtrace.ports.outbound.evaluation import LLMClient
from memtrace.ports.outbound.mem import MemSource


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
    with open_source(source, base_url, api_key, transport) as client:
        return propose_lesson(client, lesson, match)
