# Resolución de problemas: mis traces no aparecen

El SDK nunca rompe tu agente cuando falla una exportación, así que empieza por el [estado del tracing](./configuration), que cuenta los lotes que han fallado. En Python, los logs de tu aplicación muestran además por qué se rechazó el exportador de OpenTelemetry:

```python
from memtrace import flush, tracing_status

flush()
print(tracing_status())
```

En TypeScript, usa `await flush()` y `tracingStatus()`.

## `401 Unauthorized`: key no válida o revocada {#_401-unauthorized-invalid-or-revoked-key}

**Síntoma.** La exportación falla con `401` y `Missing API key` o `Invalid or revoked API key`.

**Causa.** Falta la cabecera `authorization` o está mal escrita, o la key se ha revocado.

**Solución.** Envía la key como `authorization: Bearer mtk_...`, por ejemplo con `MEMTRACE_OTLP_HEADERS="authorization=Bearer mtk_..."`. El texto en claro de una key se muestra una sola vez, así que si lo has perdido, crea una nueva en **Experiment → API keys**. Consulta [Autenticación](./authentication).

## `403 Forbidden`: `service.name` incorrecto {#_403-forbidden-wrong-service-name}

**Síntoma.** La exportación falla con `403` y un mensaje como `This API key belongs to service.name "..." and cannot write traces for "..."`, o `Every resource must carry service.name = "..."`.

**Causa.** Una key solo escribe traces de su propio experimento, y el `service.name` que envía tu agente es distinto o no existe.

**Solución.** Usa el nombre que te indica el mensaje como `service_name` en `init_tracer` (`serviceName` en TypeScript), o en `MEMTRACE_SERVICE_NAME`. Si las traces pertenecen a otro experimento, usa la key de ese experimento.

## Los spans llegan tarde, o los últimos no llegan nunca {#spans-arrive-late-or-the-last-ones-never-arrive}

**Síntoma.** Las traces aparecen unos segundos después de que el agente responda, o un script corto no muestra ninguna o solo algunas.

**Causa.** Los spans se envían por lotes, cada 5 segundos de forma predeterminada. Un proceso que termina antes del siguiente lote pierde los spans que aún están esperando.

**Solución.** Un retraso de unos segundos es normal. En scripts y funciones serverless llama a `flush()` (mantiene el tracer) o `shutdown()` (lo cierra) antes de salir, y usa `await` en TypeScript. Puedes acortar el intervalo con `MEMTRACE_BATCH_SCHEDULE_DELAY_MS` ([Configuración](./configuration)).
