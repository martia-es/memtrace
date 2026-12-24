"""Outbound ports for offline evaluation: what `run_experiment` needs, agnostic of MemTrace.

Every port here is keyword-only and sees only plain values (`Any`, `Optional[Any]`,
`Optional[str]`) — never a MemTrace-specific type. Dataset sources, sinks and LLM clients are
abstract classes the implementer inherits; `TaskFunction` and `Evaluator` stay protocols because
users write them as plain functions. An `Evaluator` works unchanged against another dataset
source, and vice versa (see ADR-027).
"""

from abc import ABC, abstractmethod
from typing import Any, Iterable, List, Mapping, Optional, Protocol, Sequence, Union

from memtrace.domain.evaluation import EvalItem, EvalItemResult, ExperimentResult, Score


class TaskFunction(Protocol):
    def __call__(self, *, item: EvalItem) -> Any:
        """Runs the user's agent on one item and returns its raw output."""
        ...


class Evaluator(Protocol):
    """A scoring function. Only `name` is required; give it whatever signature you need —
    `run_experiment` passes `input`/`output`/`expected_output`/`metadata`/`trace_id`/`trajectory`/
    `retrieved_chunks` by keyword and only the ones your `__call__` declares are required."""

    name: str

    def __call__(
        self,
        *,
        input: Any,
        output: Any,
        expected_output: Optional[Any],
        metadata: Optional[Mapping[str, Any]],
        trace_id: Optional[str],
    ) -> Union[Score, List[Score]]: ...


class DatasetSource(ABC):
    @abstractmethod
    def fetch(self) -> Iterable[EvalItem]:
        """Returns the items to evaluate. Called once per `run_experiment` call.

        A source MAY also expose a `version: Optional[str]` attribute (read after `fetch()`):
        whatever identifies exactly which data it returned. `run_experiment` records it in
        `ExperimentResult.dataset_version` so a result is always traceable to its data.
        """
        ...


class ResultsSink(ABC):
    @abstractmethod
    def save(self, result: ExperimentResult) -> None:
        """Persists a finished experiment result in one go. Never called if `sink=None`."""
        ...


class IncrementalResultsSink(ABC):
    """A sink that receives results while the experiment runs, so a crash mid-run loses nothing
    already computed (ADR-034). When a sink has these three methods, `run_experiment` uses them
    instead of `save()`. Items arrive as soon as they finish — NOT in dataset order — each with
    its position in the dataset, so the sink must not assume contiguity."""

    @abstractmethod
    def start(self, *, name: str, dataset_version: Optional[str]) -> None:
        """Called once, before the first item runs. May raise: the experiment then aborts
        without spending a single agent call.

        With `repeats > 1` it is called once per execution and also receives `repeat=RunRepeat(...)`
        (ADR-097). A sink used with `repeats > 1` must accept that keyword; `run_experiment` refuses to
        start otherwise. Sinks never used with repetitions need no change.

        A run whose kind is not the default `quality` (e.g. `redteam`) also receives `kind=...` (ADR-103). A sink
        whose `start()` does not accept it keeps working, but the run is then stored as `quality`."""
        ...

    @abstractmethod
    def add(self, index: int, item_result: EvalItemResult) -> None:
        """Called once per finished item, `index` being its position in the dataset. Should not
        raise on transient failures — buffer and retry."""
        ...

    @abstractmethod
    def finish(self, result: ExperimentResult) -> None:
        """Called once after the last item; must flush whatever is still pending."""
        ...


class LLMReply(str):
    """A model's text reply that also carries the model id the provider actually served (ADR-043 follow-up, ADR-045).

    A plain `str` subclass, so any code (and any `LLMClient` returning `str`) keeps working unchanged. A client
    that knows the resolved model — e.g. `response.model` for a floating alias — returns `LLMReply(text, model=...)`
    and the judge records that snapshot instead of the requested name, which makes silent provider-side drift
    visible as a judge change in the dashboard.
    """

    model: Optional[str]

    def __new__(cls, text: str, model: Optional[str] = None) -> "LLMReply":
        reply = super().__new__(cls, text)
        reply.model = model
        return reply


class LLMClient(ABC):
    """What an LLM-as-judge evaluator needs to ask a model something (see ADR-029).

    Deliberately the smallest possible shape (one text in, one text out) so a judge
    written against it works with any vendor/SDK, not just MemTrace's own adapter.

    A client may optionally expose a `model: str` attribute with the model it uses by default;
    judges record it on their `Score` (ADR-043). Without it, the score's `judge_model` is None
    unless the judge was given an explicit `model=`.

    `complete` may return an `LLMReply` to report the model the provider actually resolved; it then wins over
    the requested name on the `Score`.
    """

    @abstractmethod
    def complete(self, *, system: str, prompt: str, model: Optional[str] = None) -> str:
        """Sends one request and returns the model's raw text reply (optionally an `LLMReply`)."""
        ...


class EmbeddingClient(ABC):
    """What `Similarity` needs: turn texts into vectors. Same idea as `LLMClient`, for any vendor."""

    @abstractmethod
    def embed(self, *, texts: Sequence[str]) -> List[List[float]]:
        """One vector per text, in the same order."""
        ...
