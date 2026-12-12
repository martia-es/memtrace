"""`propose_fix`: a finding becomes a prompt draft for a person to review."""

from typing import Any, Optional

from memtrace.adapters.inbound.prompts.drafts import propose_fix as _propose_prompt_fix
from memtrace.application.mem.distill import distill_lesson
from memtrace.application.mem.lessons import fix_request
from memtrace.domain.lesson import Finding
from memtrace.domain.prompt import Draft
from memtrace.ports.outbound.evaluation import LLMClient


def propose_fix(
    finding: Finding,
    name: str,
    llm: LLMClient,
    *,
    tag: Optional[str] = None,
    version: Optional[int] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
) -> Draft:
    """Distills `finding` and saves a **draft** of prompt `name` that applies the lesson (flow of ADR-072; a person publishes it).

    The draft keeps the finding's example traces as its origin, so the reviewer can open them.
    """
    case, guidance = fix_request(finding, distill_lesson(finding, llm, model=model))
    return _propose_prompt_fix(
        name,
        [case],
        llm,
        tag=tag,
        version=version,
        instructions=guidance,
        model=model,
        base_url=base_url,
        api_key=api_key,
        transport=transport,
    )
