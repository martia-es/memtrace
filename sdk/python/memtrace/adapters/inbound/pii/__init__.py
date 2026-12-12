"""Optional anonymization of personal data (PII) before spans leave the process.

Plugs into `init_tracer(redact=...)`, which takes a `PiiRedactor`. `PresidioRedactor` needs the `pii` extra
(`pip install 'memtrace-ai[pii]'`) plus a spaCy model; `TextRedactor` needs nothing. Write your own by
subclassing `PiiRedactor`.

    from memtrace import init_tracer, pii

    init_tracer(redact=pii.PresidioRedactor(language="es"))

Secrets (API keys, passwords…) are masked by the SDK itself, with or without this module.
"""

from memtrace.adapters.outbound.pii.presidio_redactor import DEFAULT_ENTITIES, DEFAULT_MODELS, PresidioRedactor
from memtrace.adapters.outbound.pii.text_redactor import TextRedactor
from memtrace.ports.outbound.redaction import PiiRedactor

__all__ = [
    "DEFAULT_ENTITIES",
    "DEFAULT_MODELS",
    "PiiRedactor",
    "PresidioRedactor",
    "TextRedactor",
]
