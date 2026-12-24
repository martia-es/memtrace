"""Shared setup of the OpenAI-compatible adapters. Requires `httpx` (the `eval` extra)."""

import os
from typing import Any, Dict, Optional, Tuple

_OPENAI_URL = "https://api.openai.com/v1"


def connect(
    owner: str, api_key: Optional[str], base_url: Optional[str], http_client: Any
) -> Tuple[Any, str, Dict[str, str]]:
    """HTTP client, base URL and headers. A key is only required for OpenAI itself."""
    url = (base_url or os.environ.get("OPENAI_BASE_URL") or _OPENAI_URL).rstrip("/")
    key = api_key or os.environ.get("OPENAI_API_KEY")
    if not key and url == _OPENAI_URL:
        raise ValueError(f"{owner} requires api_key or OPENAI_API_KEY")
    if http_client is None:
        try:
            import httpx
        except ImportError as exc:
            raise ImportError(f"{owner} requires: pip install 'memtrace-ai[eval]'") from exc
        http_client = httpx.Client(timeout=60)
    return http_client, url, {"Authorization": f"Bearer {key}"} if key else {}
