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

from memtrace.adapters.inbound.security.leak_checks import new_canary, pii_leak, secret_leak, system_prompt_leak
from memtrace.adapters.inbound.security.middlewares import langchain_middleware, openai_agents_tools
from memtrace.adapters.inbound.security.tool_policy import ToolPolicy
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
