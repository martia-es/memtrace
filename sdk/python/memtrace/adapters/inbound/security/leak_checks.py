"""Leak detectors that also record what they find on the active tracer."""

from memtrace.application.security import detectors as _detectors
from memtrace.application.security.recorder import record as _record
from memtrace.dependency_container import active_service
from memtrace.domain.security import Verdict

new_canary = _detectors.new_canary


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
