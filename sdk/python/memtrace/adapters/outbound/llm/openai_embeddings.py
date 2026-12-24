"""`EmbeddingClient` for any OpenAI-compatible `/embeddings` endpoint (OpenAI, Ollama, vLLM...).

Optional: requires `pip install 'memtrace-ai[eval]'` (`httpx`).
"""

import os
from typing import Any, List, Optional, Sequence

from memtrace.ports.outbound.evaluation import EmbeddingClient

_OPENAI_URL = "https://api.openai.com/v1"
_DEFAULT_MODEL = "text-embedding-3-small"


class OpenAIEmbeddingClient(EmbeddingClient):
    """Reads `OPENAI_API_KEY` and `OPENAI_BASE_URL` when not passed. A key is only required for OpenAI itself."""

    def __init__(
        self,
        *,
        api_key: Optional[str] = None,
        base_url: Optional[str] = None,
        model: str = _DEFAULT_MODEL,
        http_client: Any = None,
    ):
        url = (base_url or os.environ.get("OPENAI_BASE_URL") or _OPENAI_URL).rstrip("/")
        key = api_key or os.environ.get("OPENAI_API_KEY")
        if not key and url == _OPENAI_URL:
            raise ValueError("OpenAIEmbeddingClient requires api_key or OPENAI_API_KEY")
        if http_client is None:
            try:
                import httpx
            except ImportError as exc:
                raise ImportError("OpenAIEmbeddingClient requires: pip install 'memtrace-ai[eval]'") from exc
            http_client = httpx.Client(timeout=60)
        self._http = http_client
        self._url = f"{url}/embeddings"
        self._headers = {"Authorization": f"Bearer {key}"} if key else {}
        self.model = model

    def embed(self, *, texts: Sequence[str]) -> List[List[float]]:
        response = self._http.post(self._url, headers=self._headers, json={"model": self.model, "input": list(texts)})
        response.raise_for_status()
        data = sorted(response.json()["data"], key=lambda d: d["index"])
        return [d["embedding"] for d in data]
