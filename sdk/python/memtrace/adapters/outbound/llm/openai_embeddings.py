"""`EmbeddingClient` for any OpenAI-compatible `/embeddings` endpoint (OpenAI, Ollama, vLLM...).

Optional: requires `pip install 'memtrace-ai[eval]'` (`httpx`).
"""

from typing import Any, List, Optional, Sequence

from memtrace.adapters.outbound.llm.openai_http import connect
from memtrace.ports.outbound.evaluation import EmbeddingClient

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
        self._http, url, self._headers = connect("OpenAIEmbeddingClient", api_key, base_url, http_client)
        self._url = f"{url}/embeddings"
        self.model = model

    def embed(self, *, texts: Sequence[str]) -> List[List[float]]:
        response = self._http.post(self._url, headers=self._headers, json={"model": self.model, "input": list(texts)})
        response.raise_for_status()
        data = sorted(response.json()["data"], key=lambda d: d["index"])
        return [d["embedding"] for d in data]
