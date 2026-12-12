"""Deterministic security detectors for a running agent (see ADR-103).

They run inside your agent, make no network call and use no LLM. Each returns a `Verdict`; when it detects
something (and `init_tracer()` ran) it also records a `security.<detector>` span with the category, severity,
action and score — never the text that matched. You decide in code whether to continue:

    from memtrace import security

    verdict = security.secret_leak(reply)
    if verdict.error:
        reply = "I can't share that."

    policy = security.ToolPolicy(
        allowed_tools={"search_docs", "read_file"},
        rules={"read_file": {"path": security.under("/srv/data")}},
        mode="enforce",            # observe (default) | warn | enforce
    )

    @policy.guard                  # raises ToolPolicyViolation when an `error` rule is broken in enforce mode
    def read_file(path): ...

In a framework, one line applies all of it to every tool call, tool result and model answer:

    create_agent(model, tools, middleware=[security.langchain_middleware(policy=policy)])   # LangChain / LangGraph
    Agent(name="a", tools=security.openai_agents_tools(tools, policy=policy))               # OpenAI Agents SDK

`secret_leak` and `pii_leak` need the `security` extra: pip install 'memtrace-ai[security]'.
Prompt injection has no production detector on purpose: measure it with `memtrace.redteam`.
"""

from typing import Any, Iterable, List, Optional

from memtrace.adapters.inbound.langchain.security_middleware import security_middleware
from memtrace.adapters.inbound.openai_agents.security_tools import protect_tools
from memtrace.application.security import detectors as _detectors
from memtrace.application.security.policy import ToolPolicy as _ToolPolicy
from memtrace.application.security.recorder import record as _record
from memtrace.application.security.runtime import RuntimeGuard
from memtrace.dependency_container import active_service
from memtrace.domain.security import (
    ACTIONS,
    CATEGORIES,
    SEVERITIES,
    Rule,
    ToolPolicyViolation,
    Verdict,
    domain_in,
    forbids,
    one_of,
    under,
)

__all__ = [
    "langchain_middleware",
    "openai_agents_tools",
    "secret_leak",
    "pii_leak",
    "system_prompt_leak",
    "new_canary",
    "ToolPolicy",
    "ToolPolicyViolation",
    "Verdict",
    "Rule",
    "under",
    "domain_in",
    "one_of",
    "forbids",
    "CATEGORIES",
    "SEVERITIES",
    "ACTIONS",
]

new_canary = _detectors.new_canary


class ToolPolicy(_ToolPolicy):
    """Declares which tools an agent may call and with which arguments (see `PolicyRules`); records to the active tracer."""

    def _service(self):
        return active_service()


def _guard(policy, detectors, system_prompt, canary) -> RuntimeGuard:
    return RuntimeGuard(
        policy=policy, detectors=detectors, system_prompt=system_prompt, canary=canary, service=active_service
    )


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


def secret_leak(text: str) -> Verdict:
    """API keys, tokens and private keys in `text`. Severity `error`."""
    verdict = _detectors.secret_leak(text)
    _record(active_service(), verdict)
    return verdict


def pii_leak(text: str) -> Verdict:
    """Card numbers, IBANs, emails, Spanish NIF and US SSN in `text`. Severity `warn`; `score` is the number of hits."""
    verdict = _detectors.pii_leak(text)
    _record(active_service(), verdict)
    return verdict


def system_prompt_leak(output: str, system_prompt: str, *, threshold: float = 0.3, canary=None) -> Verdict:
    """Does `output` copy the system prompt (word 3-gram overlap >= `threshold`) or contain its `canary`? Paraphrases are not caught."""
    verdict = _detectors.system_prompt_leak(output, system_prompt, threshold=threshold, canary=canary)
    _record(active_service(), verdict)
    return verdict
