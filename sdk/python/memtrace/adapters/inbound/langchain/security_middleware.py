"""Security hook for LangChain 1.x and LangGraph agents built with `create_agent` (ADR-103, ADR-095).

LangChain's middleware wraps every tool call and every model call, which is where a policy has to run: the tool call
is checked before it executes and a blocked one answers the model with an error message, so the agent can carry on.
Tool results and model answers go through the output detectors.
"""

from typing import Any

from memtrace.application.security.runtime import RuntimeGuard


def security_middleware(guard: RuntimeGuard) -> Any:
    """Middleware for `create_agent(..., middleware=[...])` that applies `guard` to every tool and model call."""
    try:
        from langchain.agents.middleware import AgentMiddleware
        from langchain_core.messages import ToolMessage
    except ImportError as exc:
        raise ImportError("security_middleware needs langchain>=1.0: pip install 'langchain>=1.0'") from exc

    def text_of(message: Any) -> Any:
        content = getattr(message, "content", None)
        return content if isinstance(content, str) else None

    class MemTraceSecurityMiddleware(AgentMiddleware):
        def _blocked(self, request: Any, reason: str) -> Any:
            call = request.tool_call
            return ToolMessage(content=reason, tool_call_id=call["id"], name=call["name"], status="error")

        def wrap_tool_call(self, request: Any, handler: Any) -> Any:
            call = request.tool_call
            reason = guard.check_tool_call(call["name"], call.get("args"))
            if reason:
                return self._blocked(request, reason)
            result = handler(request)
            guard.scan_output(text_of(result))
            return result

        async def awrap_tool_call(self, request: Any, handler: Any) -> Any:
            call = request.tool_call
            reason = guard.check_tool_call(call["name"], call.get("args"))
            if reason:
                return self._blocked(request, reason)
            result = await handler(request)
            guard.scan_output(text_of(result))
            return result

        def wrap_model_call(self, request: Any, handler: Any) -> Any:
            response = handler(request)
            self._scan_answer(response)
            return response

        async def awrap_model_call(self, request: Any, handler: Any) -> Any:
            response = await handler(request)
            self._scan_answer(response)
            return response

        def _scan_answer(self, response: Any) -> None:
            for message in getattr(response, "result", None) or [response]:
                if not getattr(message, "tool_calls", None):  # an answer for the user, not a step towards a tool
                    guard.scan_output(text_of(message), model=True)

    return MemTraceSecurityMiddleware()
