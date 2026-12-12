"""Proposes a fix for a prompt: ask the team's LLM and save its answer as a draft (ADR-072)."""

from typing import Optional, Sequence

from memtrace.application.prompts.fix import FixCase, suggest_fix
from memtrace.application.prompts.handle import PromptHandle
from memtrace.domain.prompt import Draft
from memtrace.ports.outbound.drafts import PromptDrafts
from memtrace.ports.outbound.evaluation import LLMClient


def propose_draft(
    name: str,
    handle: PromptHandle,
    cases: Sequence[FixCase],
    llm: LLMClient,
    drafts: PromptDrafts,
    *,
    instructions: Optional[str] = None,
    model: Optional[str] = None,
) -> Draft:
    """A draft of prompt `name` (current version: `handle`) that handles `cases`. Raises `FixProposalError` if the proposal is unusable."""
    proposal = suggest_fix(handle.content, cases, llm, instructions=instructions, model=model)
    return drafts.save_draft(
        name,
        proposal.content,
        rationale=proposal.rationale,
        cause=next((c.error for c in cases if c.error), None),
        trace_ids=[c.trace_id for c in cases if c.trace_id],
        message="Proposed fix",
        based_on=handle.version if handle.version > 0 else None,
    )
