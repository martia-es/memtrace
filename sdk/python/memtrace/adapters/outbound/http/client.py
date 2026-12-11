"""One HTTP client for every adapter that talks to MemTrace's query API."""

from typing import Any, Optional

from memtrace.application.settings import settings


def http_client(base_url: Optional[str], api_key: Optional[str], transport: Optional[Any] = None) -> Any:
    """An `httpx.Client` for the MemTrace API; `base_url` and `api_key` default to the environment settings."""
    try:
        import httpx
    except ImportError as exc:
        raise ImportError("Talking to the MemTrace API requires: pip install 'memtrace-ai[eval]'") from exc

    url = base_url or settings.api_url
    if not url:
        raise ValueError("No MemTrace API URL configured; pass base_url= or set MEMTRACE_API_URL")
    key = api_key if api_key is not None else settings.api_key
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    return httpx.Client(base_url=url, headers=headers, timeout=30.0, transport=transport)
