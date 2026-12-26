# Usa tu propio backend

La parte de tracing de la librería es OpenTelemetry puro: exporta spans OTLP estándar al endpoint que le indiques. Puedes usarla con la plataforma MemTrace, con tu propio OpenTelemetry Collector o con cualquier herramienta que reciba OTLP, y cambiar entre ellos modificando solo la configuración. El código de tu agente no cambia.

## Elige adónde van las traces {#choose-where-traces-go}

| Destino | `protocol` | `endpoint` | Extra necesario |
|---|---|---|---|
| Plataforma MemTrace | `http/protobuf` | `https://<host>/api/v1/ingest` + cabecera con la API key ([Autenticación](./authentication)) | ninguno |
| Tu OpenTelemetry Collector (HTTP) | `http/protobuf` (predeterminado) | `http://<collector>:4318` | ninguno |
| Tu OpenTelemetry Collector (gRPC) | `grpc` | `http://<collector>:4317` | `memtrace-ai[grpc]` |
| Cualquier backend OTLP que acepte HTTP (Jaeger, Tempo, Grafana Cloud, Honeycomb, Datadog...) | `http/protobuf` | la URL y la cabecera de autenticación que indique su documentación | ninguno |

```python
from memtrace import init_tracer

# Your own collector, over HTTP (the default protocol)
init_tracer(service_name="my-agent", endpoint="http://my-collector:4318")

# Your own collector, over gRPC
init_tracer(
    service_name="my-agent", protocol="grpc", endpoint="http://my-collector:4317"
)

# A hosted backend that wants a token
init_tracer(
    service_name="my-agent",
    endpoint="https://otlp.example.com",
    headers={"authorization": "Bearer <token>"},
)
```

Lo mismo con variables de entorno, para que el código no cambie entre entornos:

```bash
export MEMTRACE_OTLP_ENDPOINT=http://my-collector:4318
export MEMTRACE_OTLP_PROTOCOL=http/protobuf        # or grpc
export MEMTRACE_OTLP_HEADERS="authorization=Bearer <token>"
```

Con el protocolo HTTP, la librería añade `/v1/traces` al endpoint si falta, como indica la especificación OTLP.

## Envía a dos sitios a la vez {#send-to-two-places-at-once}

Pon tu propio collector en medio y deja que reparta. Apunta la librería al collector y configura allí dos exportadores: uno para tu herramienta y un exportador OTLP/HTTP para el endpoint de ingesta de MemTrace, con su API key como cabecera `authorization`.

```yaml
exporters:
  otlphttp/memtrace:
    endpoint: https://<host>/api/v1/ingest
    headers:
      authorization: "Bearer ${env:MEMTRACE_API_KEY}"
  otlphttp/mytool:
    endpoint: https://otlp.example.com
service:
  pipelines:
    traces:
      receivers: [otlp]
      exporters: [otlphttp/memtrace, otlphttp/mytool]
```

## Qué conservas y qué pierdes {#what-you-keep-and-what-you-lose}

El tracing funciona igual en todas partes: `@trace_step`, `trace_llm_call`, las [conversaciones](./conversations), las [integraciones](./integrations) con LangChain y Pydantic AI y el [enmascarado de datos personales](./pii). Los spans siguen las convenciones GenAI de OpenTelemetry (`gen_ai.*`), así que otras herramientas pueden leerlos.

Algunas funciones no son tracing: hablan directamente con la API de la plataforma MemTrace y necesitan `MEMTRACE_API_URL` y una API key. Sin la plataforma no están disponibles:

- La [evaluación offline](./evaluation) contra datasets de la plataforma y el envío de sus resultados.
- El [feedback de usuarios](./feedback).
- El [registro de prompts](./prompts).

## Comprueba que funciona {#check-that-it-works}

Los spans se envían por lotes, así que llama a `flush()` o `shutdown()` antes de que termine un script corto. Si no llega nada, recuerda que la librería nunca lanza excepciones hacia tu código, así que revisa primero el endpoint, el protocolo y las cabeceras: el error más habitual es un endpoint gRPC (`:4317`) usado con `http/protobuf`, o al revés.
