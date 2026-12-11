"""Optional anonymization of personal data (PII) before spans leave the process.

Plugs into `init_tracer(redact=...)`. `presidio_redactor` needs the `pii` extra
(`pip install 'memtrace-ai[pii]'`) plus a spaCy model; `text_hook` needs nothing.

    from memtrace import init_tracer
    from memtrace.adapters.inbound.sdk.pii import presidio_redactor

    init_tracer(redact=presidio_redactor(language="es"))

Secrets (API keys, passwords…) are masked by the SDK itself, with or without this module.
"""

from memtrace.adapters.outbound.pii.presidio_redactor import (
    DEFAULT_ENTITIES,
    DEFAULT_MODELS,
    presidio_redactor,
    text_hook,
)

__all__ = [
    "DEFAULT_ENTITIES",
    "DEFAULT_MODELS",
    "presidio_redactor",
    "text_hook",
]
