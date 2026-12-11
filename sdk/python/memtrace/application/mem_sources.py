"""Mem source that keeps everything in memory (no IO): for tests and for using Mem without a server."""

from typing import List, Optional, Sequence

from memtrace.domain.lesson import Finding, Lesson, SavedLesson
from memtrace.ports.outbound.mem import MemSource


class InMemoryMemSource(MemSource):
    """Serves the findings it is given and keeps the lessons proposed to it in `lessons`."""

    def __init__(self, findings: Sequence[Finding] = ()) -> None:
        self._findings = list(findings)
        self.lessons: List[Lesson] = []

    def findings(self, *, since: Optional[str] = None, until: Optional[str] = None) -> List[Finding]:
        return list(self._findings)

    def save_lesson(self, lesson: Lesson) -> SavedLesson:
        self.lessons.append(lesson)
        return SavedLesson(lesson_id=f"local-{len(self.lessons)}", status="proposed", version=1)

    def close(self) -> None:
        pass
