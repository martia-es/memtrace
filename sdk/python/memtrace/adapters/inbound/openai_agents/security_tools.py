"""Security hook for the OpenAI Agents SDK (ADR-103, ADR-095).

A function tool of the Agents SDK is a `FunctionTool` whose `on_invoke_tool(context, arguments_json)` runs it. Wrapping
that function checks the policy before the call and the detectors on the result, whatever the SDK version. A blocked
call answers the model with an error message instead of raising, so the run carries on.
"""

import dataclasses
import json
from typing import Any, Iterable, List

from memtrace.application.security.runtime import RuntimeGuard


def _arguments(raw: Any) -> Any:
    try:
        parsed = json.loads(raw) if isinstance(raw, str) else raw
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def protect_tools(tools: Iterable[Any], guard: RuntimeGuard) -> List[Any]:
    """Copies of `tools` whose function tools go through `guard`; hosted and other tools are returned untouched."""
    try:
        from agents import FunctionTool
    except ImportError as exc:
        raise ImportError(
            "protect_tools needs the OpenAI Agents SDK: pip install 'memtrace-ai[openai-agents]'"
        ) from exc

    def wrap(tool: Any) -> Any:
        invoke = tool.on_invoke_tool

        async def guarded(context: Any, arguments_json: str) -> Any:
            reason = guard.check_tool_call(tool.name, _arguments(arguments_json))
            if reason:
                return reason
            result = await invoke(context, arguments_json)
            guard.scan_output(result)
            return result

        return dataclasses.replace(tool, on_invoke_tool=guarded)

    return [wrap(t) if isinstance(t, FunctionTool) else t for t in tools]
