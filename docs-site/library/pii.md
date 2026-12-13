# Anonymizing personal data

MemTrace masks **secrets** (API keys, passwords, tokens) on its own. **Personal data** (names, emails, phone numbers, national IDs, card numbers) has no fixed shape, so it is anonymized only if you turn it on. This page shows how, so that nothing personal reaches the platform's storage.

## Why anonymize in the SDK

With content capture on, prompts, completions and tool arguments are stored as trace data. Anonymizing in the SDK, before spans are exported, means personal data never leaves your process in clear text, so nothing downstream has to be trusted to clean it.

Your options, from strongest to most flexible:

1. **Do not capture content** (`MEMTRACE_CAPTURE_CONTENT=false`). Only names, timings, models and token counts are stored. Nothing personal can leak, but the dashboard has no transcripts.
2. **Capture content (the default) and anonymize it** with the steps below.
3. **Capture content as is**, only if your data policy allows it. Secrets are still masked.

## A second net on the platform

The SDK is the strongest layer, but it only works if the agent turns it on. As a safety net, the platform's Collector also masks, **before anything is written to the database**, personal data with a fixed format: emails, card numbers, IBANs, Spanish DNI/NIE, US SSN, phone numbers and IPv4 addresses. It applies to every agent, whatever its SDK settings. Names and free text have no fixed format, so only the SDK can catch them. See [Data protection](/platform/data-protection).

## Install

::: tip TypeScript
Presidio has no JavaScript engine, so `pii.PresidioRedactor` asks a Presidio analyzer service (same recognizers and models as the Python SDK) and masks the findings with `****`. Run the service next to the agent, because the text of your spans is sent to it:

```bash
docker run -p 5002:3000 mcr.microsoft.com/presidio-analyzer
```

If it stops answering, the content is replaced by `[UNSERIALIZABLE]` and never exported unmasked. To mask with your own rule, use `new pii.TextRedactor((text) => ...)` or implement `pii.PiiRedactor`. The rest of this page describes the Python SDK.
:::

```bash
pip install "memtrace-ai[pii]"
python -m spacy download en_core_web_sm      # English
python -m spacy download es_core_news_md     # Spanish
```

The extra installs [Microsoft Presidio](https://microsoft.github.io/presidio/) and spaCy. The language model is a separate download because it is large. Nothing is loaded unless you ask for it: `import memtrace` never imports any of this.

::: tip Using uv?
`python -m spacy download` needs pip, which uv environments do not include. Install the model wheel directly instead:

```bash
uv pip install "es-core-news-md @ https://github.com/explosion/spacy-models/releases/download/es_core_news_md-3.8.0/es_core_news_md-3.8.0-py3-none-any.whl"
```

Or declare it as a dependency in your `pyproject.toml` with the same URL.
:::

## Turn it on

::: code-group

```python [Python]
from memtrace import init_tracer
from memtrace import pii

init_tracer(redact=pii.PresidioRedactor(language="es"))
```

```ts [TypeScript]
import { initTracer, pii } from "@memtrace-ai/sdk";

initTracer({ redact: await pii.PresidioRedactor.create({ language: "es", url: "http://localhost:5002" }) });
```

:::

With `MEMTRACE_CAPTURE_CONTENT=true`, a span that would have stored

```text
Hola, soy María García, mi DNI es 12345678Z y mi correo maria@example.com
```

is exported as

```text
Hola, soy ****, mi DNI es **** y mi correo ****
```

Every mask is the same fixed `****`, whatever the type or length of the data. It is the same mask MemTrace uses for secrets, and the platform applies it too (see below).

It runs on every span before export, whatever created it: your `@trace_step` functions, LangChain, Pydantic AI, or any auto-instrumented library. Structure is preserved: in a list of chat messages only the text is rewritten; roles, token counts and IDs are left alone.

`PresidioRedactor` loads the model when you create it, so a missing extra or model fails at startup, not silently later:

- no `pii` extra: `ImportError`
- model not downloaded: `RuntimeError` with the exact `spacy download` command to run

## What it detects

By default: `PERSON`, `EMAIL_ADDRESS`, `PHONE_NUMBER`, `CREDIT_CARD`, `IBAN_CODE`, `IP_ADDRESS`, `CRYPTO`, `MEDICAL_LICENSE`, `US_SSN`, `US_PASSPORT`, `US_ITIN`, `US_DRIVER_LICENSE`, `US_BANK_NUMBER`, `UK_NHS`, and for Spanish `ES_NIF` and `ES_NIE`.

Locations, organizations, dates and URLs are **off by default**: they are common in harmless text (a weather agent asked about "San Francisco" would have every trace masked). Ask for them if you need them.

## Options

```python
pii.PresidioRedactor(
    language="es",
    entities=["PERSON", "EMAIL_ADDRESS", "LOCATION"],  # replace the default list
    score_threshold=0.5,  # mask only findings at least this confident (0-1)
    models={"es": "es_core_news_lg"},  # a larger model than the default
    allow_list=["Acme", "MemTrace"],  # exact strings that are never masked
)
```

| Option | Default | Notes |
|---|---|---|
| `language` | `"en"` | One language per redactor. `"en"` and `"es"` work out of the box; for others pass `models` |
| `entities` | the list above | Any [Presidio entity](https://microsoft.github.io/presidio/supported_entities/) the language supports |
| `score_threshold` | `0.4` | Raise it to mask less (fewer false positives), lower it to mask more |
| `models` | `en_core_web_sm`, `es_core_news_md` | Any spaCy model name per language. Larger models (`lg`, `trf`) find names better but use more memory and time |
| `allow_list` | none | Company or product names that look like people or places |

## Accuracy and cost

- **It is not perfect.** Names are found with a statistical model, so some are missed and some ordinary words are masked (the small Spanish model, for instance, masks "Hola" as a person, which is why the default is the medium one). Try a larger model and tune `score_threshold` and `allow_list` on your own traffic, then look at real traces in the dashboard before relying on it.
- **Speed.** A few milliseconds per distinct text with the default models. Results are cached per text, so a conversation history that is resent on every turn is analyzed once. It runs in the background exporter thread, not in your agent's request path; under very heavy traffic the export queue can back up (see `MEMTRACE_BATCH_MAX_QUEUE_SIZE`).
- **Language.** Text in another language than the one configured is analyzed with the wrong model. Names in mixed-language text are the usual miss.
- **Session ids are not anonymized.** `session("...")` ids appear in dashboard URLs; use an opaque id, never an email or a name.

## Your own rules

`PresidioRedactor` is one implementation of the `PiiRedactor` interface that `init_tracer(redact=...)` takes. To plug in any other detector, or a couple of regular expressions, wrap a `str -> str` function in `TextRedactor`. It applies your function to every string in the span's content and keeps the structure:

```python
import re
from memtrace import init_tracer
from memtrace import pii

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
init_tracer(redact=pii.TextRedactor(lambda text: EMAIL.sub("<email>", text)))
```

For a detector that is not a plain text function, subclass `PiiRedactor` and implement `redact(value)`, which receives text or JSON-compatible data and returns what to keep. A plain function is not accepted: the redactor has to name the interface it implements.

If your redactor raises, MemTrace exports a placeholder instead of the original content: a bug in a redactor never leaks data. See [Configuration](./configuration#redaction) for how the built-in secret masking and the hook fit together.
