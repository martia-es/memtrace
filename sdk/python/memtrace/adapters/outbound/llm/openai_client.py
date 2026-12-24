"""`LLMClient` for any OpenAI-compatible `/chat/completions` endpoint (OpenAI, Ollama, vLLM...).

Optional: requires `pip install 'memtrace-ai[eval]'` (`httpx`).
"""

from typing import Any, Optional

from memtrace.adapters.outbound.llm.openai_http import connect
from memtrace.ports.outbound.evaluation import LLMClient, LLMReply


class OpenAIJudgeClient(LLMClient):
    """`model` is required. Reads `OPENAI_API_KEY` and `OPENAI_BASE_URL` when not passed."""

    def __init__(
        self, *, model: str, api_key: Optional[str] = None, base_url: Optional[str] = None, http_client: Any = None
    ):
        self._http, url, self._headers = connect("OpenAIJudgeClient", api_key, base_url, http_client)
        self._url = f"{url}/chat/completions"
        self._model = model

    @property
    def model(self) -> str:
        """Default model, recorded on judge scores (ADR-043)."""
        return self._model

    def complete(self, *, system: str, prompt: str, model: Optional[str] = None) -> str:
        response = self._http.post(
            self._url,
            headers=self._headers,
            json={
                "model": model or self._model,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            },
        )
        response.raise_for_status()
        body = response.json()
        content = body["choices"][0]["message"]["content"]
        if not isinstance(content, str):
            raise ValueError("The chat completion has no text content")
        return LLMReply(content, model=body.get("model"))
