"""`save_draft` and `propose_fix`: new prompt versions that a person reviews and publishes."""

from contextlib import contextmanager
from typing import Any, Iterator, Optional, Sequence

from memtrace.adapters.inbound.prompts.loading import get
from memtrace.application.prompts.drafts import propose_draft
from memtrace.application.prompts.fix import FixCase
from memtrace.domain.prompt import Draft
from memtrace.ports.outbound.drafts import PromptDrafts
from memtrace.ports.outbound.evaluation import LLMClient


def save_draft(
    name: str,
    content: str,
    *,
    rationale: str = "",
    cause: Optional[str] = None,
    trace_ids: Sequence[str] = (),
    message: str = "",
    based_on: Optional[int] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
) -> Draft:
    """Saves `content` as a **draft** of prompt `name` (it must belong to this agent in MemTrace).

    A draft can be tried in the playground and evaluated (ask for it by number with `prompts.get(name, version=N)`), but it
    receives no tag and nothing publishes it by itself: a person reviews it in MemTrace and publishes or discards it.
    Needs `pip install 'memtrace-ai[eval]'`, `MEMTRACE_API_URL` and `MEMTRACE_API_KEY`.
    """
    with _open_drafts(base_url, api_key, transport) as drafts:
        return drafts.save_draft(
            name, content, message=message, based_on=based_on, trace_ids=trace_ids, cause=cause, rationale=rationale
        )


def propose_fix(
    name: str,
    cases: Sequence[FixCase],
    llm: LLMClient,
    *,
    tag: Optional[str] = None,
    version: Optional[int] = None,
    instructions: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    transport: Optional[Any] = None,
) -> Draft:
    """Reads the current version of prompt `name`, asks **your** LLM (`llm`) how to fix `cases`, and saves the result as a draft.

    `cases` are the failures to fix: ``FixCase(input="...", error="...", output="...", trace_id="...")``. `llm` is anything with
    ``complete(system=..., prompt=..., model=...)`` (the same shape as the judges' client, e.g. `AnthropicJudgeClient`):
    MemTrace never sees your provider key, and the cases are sent to the provider you choose. Nothing is published: the
    returned draft has to be reviewed, tested and published by a person. Raises `FixProposalError` if the model's proposal
    would break the agent (it changes the `{{variables}}`, or does not change anything).
    """
    handle = get(name, tag=tag, version=version)
    with _open_drafts(base_url, api_key, transport) as drafts:
        return propose_draft(name, handle, cases, llm, drafts, instructions=instructions, model=model)


@contextmanager
def _open_drafts(base_url: Optional[str], api_key: Optional[str], transport: Optional[Any]) -> Iterator[PromptDrafts]:
    from memtrace.adapters.outbound.http.prompt_client import HttpPromptClient

    client = HttpPromptClient(base_url, api_key, transport=transport)
    try:
        yield client
    finally:
        client.close()
