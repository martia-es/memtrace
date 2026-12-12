"""One-line protection for LangChain / LangGraph and OpenAI Agents SDK agents."""

from typing import Any, Iterable, List, Optional

from memtrace.adapters.inbound.langchain.security_middleware import security_middleware
from memtrace.adapters.inbound.openai_agents.security_tools import protect_tools
from memtrace.application.security.policy import ToolPolicy
from memtrace.application.security.runtime import RuntimeGuard
from memtrace.dependency_container import active_service


def langchain_middleware(
    *,
    policy: Optional[ToolPolicy] = None,
    detectors: Iterable[str] = ("secret_leak", "pii_leak"),
    system_prompt: Optional[str] = None,
    canary: Optional[str] = None,
) -> Any:
    """One line to protect a LangChain 1.x / LangGraph agent: `create_agent(model, tools, middleware=[langchain_middleware(policy=policy)])`.

    Checks every tool call against `policy` (a blocked call answers the model with an error, the run goes on) and runs
    `detectors` on every tool result and model answer. Pass `system_prompt` (and its `canary`) to also detect a leak of it.
    """
    return security_middleware(_guard(policy, detectors, system_prompt, canary))


def openai_agents_tools(
    tools: Iterable[Any],
    *,
    policy: Optional[ToolPolicy] = None,
    detectors: Iterable[str] = ("secret_leak", "pii_leak"),
) -> List[Any]:
    """One line to protect an OpenAI Agents SDK agent: `Agent(..., tools=openai_agents_tools(tools, policy=policy))`.

    Same behavior as `langchain_middleware`, applied to the function tools of the agent.
    """
    return protect_tools(tools, _guard(policy, detectors, None, None))


def _guard(policy, detectors, system_prompt, canary) -> RuntimeGuard:
    return RuntimeGuard(
        policy=policy, detectors=detectors, system_prompt=system_prompt, canary=canary, service=active_service
    )
