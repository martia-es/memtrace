# Autenticación

La plataforma solo acepta traces que lleven una **API key** vinculada a un experimento.

1. Crea una key para tu experimento en la plataforma MemTrace (**Experiment → API keys**). Las keys tienen el aspecto `mtk_Ab3xY9...`.
2. El texto en claro se muestra **una sola vez**. Guárdalo como secreto; solo se conserva su hash.
3. Envíala como bearer token por OTLP/HTTP a tu endpoint de MemTrace (`/api/v1/ingest`).

```python
from memtrace import init_tracer

init_tracer(
    service_name="my-agent",
    protocol="http/protobuf",  # the default
    endpoint="https://<your-host>/api/v1/ingest",
    headers={"authorization": "Bearer mtk_Ab3xY9..."},
)
```

O con variables de entorno:

```bash
export MEMTRACE_OTLP_PROTOCOL=http/protobuf
export MEMTRACE_OTLP_ENDPOINT=https://<your-host>/api/v1/ingest
export MEMTRACE_OTLP_HEADERS="authorization=Bearer mtk_Ab3xY9..."
```

Una key no válida o revocada se rechaza con `401`.

Una key solo escribe traces de su propio experimento. Cada trace debe llevar el `service.name` del experimento al que pertenece la key (el `service_name` que pasas a `init_tracer`, o `MEMTRACE_SERVICE_NAME`); uno distinto, o ninguno, se rechaza con `403` y el mensaje te dice qué nombre usar. Las traces deben enviarse sin comprimir o con gzip.

::: tip Todavía no hay opción `api_key`
El SDK no tiene un argumento `api_key` específico. Pasa la key con `headers`, como arriba.
:::
