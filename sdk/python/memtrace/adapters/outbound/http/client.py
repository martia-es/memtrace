"""One HTTP client for every adapter that talks to MemTrace's query API."""

from typing import Any, Optional, Tuple

from memtrace.application.settings import settings


def api_credentials(base_url: Optional[str], api_key: Optional[str]) -> Tuple[str, Optional[str]]:
    """`(url, key)` of the MemTrace API, defaulting to the environment settings. Raises `ValueError` without a URL."""
    url = base_url or settings.api_url
    if not url:
        raise ValueError("No MemTrace API URL configured; pass base_url= or set MEMTRACE_API_URL")
    return url, api_key if api_key is not None else settings.api_key


def http_client(
    base_url: Optional[str], api_key: Optional[str], transport: Optional[Any] = None, *, timeout: float = 30.0
) -> Any:
    """An `httpx.Client` for the MemTrace API; `base_url` and `api_key` default to the environment settings."""
    try:
        import httpx
    except ImportError as exc:
        raise ImportError("Talking to the MemTrace API requires: pip install 'memtrace-ai[eval]'") from exc

    url, key = api_credentials(base_url, api_key)
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    return httpx.Client(base_url=url, headers=headers, timeout=timeout, transport=transport)
