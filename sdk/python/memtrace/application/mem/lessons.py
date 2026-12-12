"""Use cases over a finding and its lesson: proposing the lesson and turning it into a prompt fix."""

from dataclasses import replace
from typing import Mapping, Optional, Sequence, Tuple

from memtrace.application.prompts.fix import FixCase
from memtrace.domain.lesson import Finding, Lesson, LessonError, SavedLesson
from memtrace.ports.outbound.mem import MemSource


def propose_lesson(
    source: MemSource, lesson: Lesson, match: Optional[Mapping[str, Sequence[str]]] = None
) -> SavedLesson:
    """Sends `lesson` to `source` with the trigger `match` (default: the lesson's). Raises `LessonError` without one."""
    trigger = {key: tuple(values) for key, values in (match if match is not None else lesson.match).items() if values}
    if not trigger:
        raise LessonError(
            "This lesson has no trigger: pass match={'tools': [...]} (or 'errorCategories' / 'intents') to say when it applies"
        )
    return source.save_lesson(replace(lesson, match=trigger))


def fix_request(finding: Finding, lesson: Lesson) -> Tuple[FixCase, str]:
    """The failing case and the guidance that ask an LLM to apply `lesson` to a prompt."""
    case = FixCase(
        input=f"Requests where: {finding.rule}",
        error=finding.decisive_error or finding.cause,
        trace_id=next(iter(finding.example_trace_ids), None),
    )
    return case, f"Apply this lesson: {lesson.guidance} (applies when: {lesson.situation})"
