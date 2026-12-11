"""HTTP adapter for end-user feedback (👍/👎) against MemTrace's own query API (ADR-062).

Optional: requires `pip install 'memtrace-ai[eval]'` (httpx), like the other HTTP adapters.

Contract (JSON keys are camelCase, like every other endpoint; the agent's API key is the credential):
    POST   {base_url}/traces/{trace_id}/feedback
           body {"rating": 1 | -1, "comment"?, "spanId"?, "endUserId"?, "externalMessageId"?}  -> 201
    DELETE {base_url}/traces/{trace_id}/feedback[?endUserId=&spanId=]                          -> 204
"""

from typing import Any, Dict, Optional

from memtrace.adapters.outbound.http.client import http_client
from memtrace.ports.outbound.feedback import FeedbackSink


class HttpFeedbackSink(FeedbackSink):
    def __init__(
        self, base_url: Optional[str] = None, api_key: Optional[str] = None, *, transport: Optional[Any] = None
    ) -> None:
        self._base_url = base_url
        self._api_key = api_key
        self._transport = transport

    def post(
        self,
        trace_id: str,
        rating: int,
        *,
        comment: Optional[str] = None,
        span_id: Optional[str] = None,
        end_user_id: Optional[str] = None,
        external_message_id: Optional[str] = None,
    ) -> None:
        body: Dict[str, Any] = {"rating": rating}
        optional = {
            "comment": comment,
            "spanId": span_id,
            "endUserId": end_user_id,
            "externalMessageId": external_message_id,
        }
        body.update({key: value for key, value in optional.items() if value is not None})
        with http_client(self._base_url, self._api_key, self._transport) as client:
            client.post(f"/traces/{trace_id}/feedback", json=body).raise_for_status()

    def delete(self, trace_id: str, *, span_id: Optional[str] = None, end_user_id: Optional[str] = None) -> None:
        params = {k: v for k, v in {"spanId": span_id, "endUserId": end_user_id}.items() if v is not None}
        with http_client(self._base_url, self._api_key, self._transport) as client:
            client.delete(f"/traces/{trace_id}/feedback", params=params).raise_for_status()
