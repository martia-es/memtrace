# Troubleshooting: my traces do not show up

The SDK never breaks your agent when an export fails, so start with the [tracing status](./configuration), which counts the batches that failed. In Python, your application's logs also show why the OpenTelemetry exporter was rejected:

```python
from memtrace import flush, tracing_status

flush()
print(tracing_status())
```

In TypeScript, use `await flush()` and `tracingStatus()`.

## `401 Unauthorized`: invalid or revoked key

**Symptom.** The export fails with `401` and `Missing API key` or `Invalid or revoked API key`.

**Cause.** The `authorization` header is missing or mistyped, or the key was revoked.

**Fix.** Send the key as `authorization: Bearer mtk_...`, for example with `MEMTRACE_OTLP_HEADERS="authorization=Bearer mtk_..."`. The plaintext of a key is shown only once, so if you lost it, create a new one in **Experiment → API keys**. See [Authentication](./authentication).

## `403 Forbidden`: wrong `service.name`

**Symptom.** The export fails with `403` and a message such as `This API key belongs to service.name "..." and cannot write traces for "..."`, or `Every resource must carry service.name = "..."`.

**Cause.** A key only writes traces of its own experiment, and the `service.name` your agent sends is different or missing.

**Fix.** Use the name the message gives you as `service_name` in `init_tracer` (`serviceName` in TypeScript), or in `MEMTRACE_SERVICE_NAME`. If the traces belong to another experiment, use that experiment's key.

## Spans arrive late, or the last ones never arrive

**Symptom.** Traces appear a few seconds after the agent answers, or a short script shows none or only some of them.

**Cause.** Spans are sent in batches, every 5 seconds by default. A process that ends before the next batch loses the spans still waiting.

**Fix.** A delay of a few seconds is normal. In scripts and serverless functions call `flush()` (keeps the tracer) or `shutdown()` (closes it) before exiting, and `await` them in TypeScript. You can shorten the interval with `MEMTRACE_BATCH_SCHEDULE_DELAY_MS` ([Configuration](./configuration)).
