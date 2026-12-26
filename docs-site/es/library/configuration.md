# Configuración

Para diagnosticar el tracing, llama a `memtrace.tracing_status()` en Python o a `tracingStatus()` en TypeScript. La instantánea informa del ciclo de vida del tracer, de los lotes de exportación completados con éxito y fallidos, y de un código fijo del último error. No contiene el texto del error. Los contadores se reinician en la inicialización y siguen disponibles tras el apagado; el último error se conserva hasta la reinicialización. Que el exportador tenga éxito no garantiza el almacenamiento en el backend, y los spans descartados antes de la exportación no se cuentan. Haz flush antes de inspeccionar un proceso de corta duración.

Los ajustes se pueden pasar a `init_tracer` o definir como variables de entorno.

| Variable | Valor predeterminado | Descripción |
|---|---|---|
| `MEMTRACE_ENABLED` | `true` | `false` convierte el SDK en un no-op |
| `MEMTRACE_SERVICE_NAME` | `default-agent` | `service.name` de OTel |
| `MEMTRACE_SERVICE_VERSION`, `MEMTRACE_ENVIRONMENT` | ninguno | Atributos de recurso |
| `MEMTRACE_GIT_SHA` | auto | Commit del código en ejecución. Si no está definida, el SDK lee `GIT_SHA`, `GITHUB_SHA`, `CI_COMMIT_SHA`, `VERCEL_GIT_COMMIT_SHA`, `RENDER_GIT_COMMIT` o `HEROKU_SLUG_COMMIT`, y como último recurso `git rev-parse HEAD`. Se envía en cada trace como `vcs.repository.ref.revision` |
| `MEMTRACE_OTLP_ENDPOINT` | `http://localhost:4318` (http), `:4317` (grpc) | Adónde enviar las traces: cualquier endpoint OTLP, consulta [Usa tu propio backend](./bring-your-own-backend). Contra una plataforma MemTrace usa su gateway de ingesta (`https://<host>/api/v1/ingest`) con una API key: la plataforma no acepta gRPC ni traces enviadas directamente a su collector |
| `MEMTRACE_OTLP_PROTOCOL` | `http/protobuf` | O `grpc` (necesita el extra `grpc`) |
| `MEMTRACE_OTLP_HEADERS` | ninguno | `k1=v1,k2=v2` |
| `MEMTRACE_CAPTURE_CONTENT` | `true` | Almacena prompts, respuestas y argumentos de herramientas |
| `MEMTRACE_MAX_CONTENT_LENGTH` | `16384` | Límite de truncado del contenido capturado |
| `MEMTRACE_REDACT_KEYS` | ninguno | Nombres de claves adicionales que enmascarar en el contenido capturado, separados por comas (p. ej. `ssn,phone`) |
| `MEMTRACE_SPAN_TTL_SECONDS` | `3600` | Cierra los spans huérfanos (también se comprueba en segundo plano) |
| `MEMTRACE_MAX_ACTIVE_RUNS` | `10000` | Tope de spans en curso; a partir de él se cierran antes los más antiguos |
| `MEMTRACE_EXPORT_TIMEOUT_MS` | `5000` | Timeout del exportador por lotes |
| `MEMTRACE_BATCH_MAX_QUEUE_SIZE` | `2048` | Tamaño de la cola de lotes |
| `MEMTRACE_BATCH_SCHEDULE_DELAY_MS` | `5000` | Intervalo de envío de lotes |
| `MEMTRACE_BATCH_MAX_EXPORT_SIZE` | `512` | Spans por exportación |
| `MEMTRACE_API_URL` | ninguno | URL base de la API de consulta, incluido el id del experimento; la usa la [evaluación offline](./evaluation#send-them-to-memtrace-dataset-id) |
| `MEMTRACE_API_KEY` | ninguno | API key de agente para la API de consulta (la misma key que se usa para el tracing) |
| `MEMTRACE_ALLOW_PROMPT_OVERRIDE` | `false` | Permite que el [playground](./prompts#try-a-version-in-the-real-agent) de MemTrace ejecute otra versión del prompt en este agente para una petición. Actívalo solo en entornos que no sean de producción |
| `MEMTRACE_PROMPT_REFRESH_SECONDS`, `MEMTRACE_PROMPT_USAGE_SECONDS`, `MEMTRACE_PROMPT_TIMEOUT_SECONDS`, `MEMTRACE_PROMPT_CACHE_DIR` | `30`, `300`, `3`, ninguno | Cómo se sigue y se informa el [registro de prompts](./prompts#configuration) |

Para un certificado TLS autofirmado, usa un endpoint `https://` y la variable estándar `OTEL_EXPORTER_OTLP_CERTIFICATE`.

## Privacidad y captura de contenido {#privacy-and-content-capture}

De forma predeterminada, MemTrace registra nombres, tiempos, modelos, recuentos de tokens, errores **y contenido**: prompts, respuestas y argumentos de funciones, truncados a `MEMTRACE_MAX_CONTENT_LENGTH`. Si tu agente maneja datos personales o sensibles, [anonimízalos](./pii) o define `MEMTRACE_CAPTURE_CONTENT=false` para registrar solo metadatos; en ese caso las transcripciones de las conversaciones quedan vacías.

Las [integraciones automáticas con Pydantic AI y LangChain](./integrations) respetan el mismo interruptor: no registran prompts ni respuestas cuando es `false`.

### Redacción de datos {#redaction}

La redacción se ejecuta en **cada span antes de que salga de tu proceso**, lo haya creado quien lo haya creado: decoradores de MemTrace, el handler de LangChain, Pydantic AI o cualquier librería autoinstrumentada. Se aplica a atributos, mensajes de excepción y estados de error, y está activa incluso cuando la captura de contenido está desactivada.

Qué se enmascara como `****`:

- **Por nombre**: cualquier valor cuya clave contenga `api_key`, `password`, `secret`, `authorization`, `access_token`, `refresh_token`, `private_key`, `credential` o `cookie` (sin distinguir mayúsculas, a cualquier profundidad). Añade las tuyas con `MEMTRACE_REDACT_KEYS`. `token` por sí solo no está en la lista, así que `max_tokens` e `input_tokens` siguen siendo legibles.
- **Por forma**, en cualquier parte del texto, prompts incluidos: keys `sk-…` de OpenAI/Anthropic, keys de AWS, GitHub, Google y Slack, JWT, tokens `Bearer …`, keys `mtk_…` de MemTrace, bloques de clave privada, `user:password@` en URL y pares del estilo `password=…`.

Los datos personales sin una forma fija (nombres, emails, direcciones) no se detectan de forma predeterminada. Para anonimizarlos, usa el [extra `pii`](./pii) opcional (`init_tracer(redact=pii.PresidioRedactor())`) o pasa tu propio `PiiRedactor`. Recibe el contenido de cada span (datos compatibles con JSON o texto) y devuelve lo que se debe conservar:

```python
from memtrace import pii

class ScrubPii(pii.PiiRedactor):
    def redact(self, value):
        return scrub_pii(value)

init_tracer(redact=ScrubPii())
```

Si el redactor lanza una excepción, MemTrace almacena un marcador de posición en lugar del contenido en bruto.

## Versión del código en cada trace {#code-version-on-every-trace}

Cada trace lleva el commit del código que la produjo (`vcs.repository.ref.revision`), para que puedas saber qué versión respondió qué. El SDK encuentra el commit por sí mismo; en una imagen Docker construida por tu CI solo tienes que pasarlo una vez:

```dockerfile
ARG GIT_SHA
ENV GIT_SHA=$GIT_SHA
```

```yaml
# GitHub Actions: the value is the commit being built, so it changes on every build
docker build --build-arg GIT_SHA=${{ github.sha }} -t my-assistant .
```

Las plataformas que ya exponen el commit (Vercel, Render, Heroku) no necesitan nada. Cuando se ejecuta desde un checkout local, el SDK además marca las traces con `memtrace.revision.dirty` si hay cambios sin commit. Sin commit, las traces se siguen enviando, solo que sin versión.
