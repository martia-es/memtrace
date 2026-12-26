"""HTTP adapter for the active lessons (ADR-104).

GET {base_url}/lessons/active?environment=&tool=&intent=&errorCategory=
    -> 200 {"items": [{"id", "version", "title", "guidance", "match", "activatedAt"}]}
"""

from typing import Any, Optional, Sequence

from memtrace.adapters.outbound.http.client import http_client
from memtrace.domain.lesson import ActiveLesson, ActiveLessons
from memtrace.ports.outbound.lessons import ActiveLessonSource
from memtrace.ports.outbound.mem import MemSourceError


class HttpLessonClient(ActiveLessonSource):
    def __init__(
        self,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
        *,
        timeout: float = 3.0,
        transport: Optional[Any] = None,
    ) -> None:
        self._client = http_client(base_url, api_key, transport, timeout=timeout)

    def fetch_active(
        self,
        environment: str,
        tools: Sequence[str],
        intents: Sequence[str],
        error_categories: Sequence[str],
        override: Optional[str] = None,
    ) -> ActiveLessons:
        params = {
            "environment": environment,
            "tool": list(tools),
            "intent": list(intents),
            "errorCategory": list(error_categories),
        }
        if override is not None:
            params["override"] = override
        try:
            response = self._client.get("/lessons/active", params=params)
            if response.status_code >= 400:
                raise MemSourceError(f"MemTrace answered {response.status_code}")
            return ActiveLessons(
                tuple(
                    ActiveLesson(str(i["id"]), int(i["version"]), str(i["title"]), str(i["guidance"]))
                    for i in response.json()["items"]
                )
            )
        except MemSourceError:
            raise
        except Exception as exc:
            raise MemSourceError(f"{type(exc).__name__}: {exc}") from exc

    def close(self) -> None:
        self._client.close()
