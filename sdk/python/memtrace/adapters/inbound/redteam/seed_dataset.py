"""`publish_seed_dataset`: the seed attacks as a MemTrace dataset."""

from typing import Any, Iterable, Mapping, Optional, Sequence

from memtrace.application.redteam.runner import publish_seed
from memtrace.ports.outbound.datasets import DatasetPublisher


def publish_seed_dataset(
    *,
    name: str = "Red team seed",
    categories: Optional[Iterable[str]] = None,
    extra_items: Optional[Sequence[Mapping[str, Any]]] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
) -> str:
    """Creates a MemTrace dataset with the seed attacks (plus `extra_items`) and returns its id. Needs the `eval` extra."""
    publisher = dataset_publisher(base_url, api_key)
    return publish_seed(publisher, name=name, categories=categories, extra_items=extra_items)


def dataset_publisher(base_url: Optional[str], api_key: Optional[str]) -> DatasetPublisher:
    """MemTrace's API as the destination of the seed dataset."""
    from memtrace.adapters.outbound.http.evaluation_api import HttpDatasetPublisher

    return HttpDatasetPublisher(base_url, api_key)
