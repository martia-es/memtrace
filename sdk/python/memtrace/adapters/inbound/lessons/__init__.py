"""The rules approved in MemTrace for this agent (ADR-104).

    from memtrace import lessons

    rules = lessons.get(tools=["get_forecast"])        # every filter is optional
    system = prompt.compile(city=city, lessons=rules.text)

The environment is `MEMTRACE_ENVIRONMENT` unless you pass `environment=`. Answers are cached for a minute, and if
MemTrace cannot be reached the last known rules (or none) are returned: it never raises. Call it inside the turn so the
trace records which rules were used. Needs `pip install 'memtrace-ai[eval]'`, `MEMTRACE_API_URL` and `MEMTRACE_API_KEY`.
"""

from memtrace.adapters.inbound.lessons.loading import aget, get
from memtrace.domain.lesson import ActiveLesson, ActiveLessons

__all__ = ["get", "aget", "ActiveLesson", "ActiveLessons"]
