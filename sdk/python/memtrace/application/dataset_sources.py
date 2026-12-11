"""Dataset source over data the caller already holds in memory (no IO)."""

from typing import Any, Iterable, Mapping, Union

from memtrace.domain.evaluation import EvalItem


class InMemoryDatasetSource:
    """Wraps data the caller already has (no MemTrace dependency) into a `DatasetSource`."""

    def __init__(self, items: Iterable[Union[Mapping[str, Any], EvalItem]]):
        self._items = list(items)

    def fetch(self) -> Iterable[EvalItem]:
        for item in self._items:
            if isinstance(item, EvalItem):
                yield item
            else:
                yield EvalItem(
                    input=item["input"],
                    expected_output=item.get("expected_output"),
                    metadata=item.get("metadata"),
                )
