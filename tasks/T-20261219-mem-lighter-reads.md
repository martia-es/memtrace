---
id: T-20261219-mem-lighter-reads
status: done
phase: Mem (2.0 Observar, robustez con trazas grandes)
review: human
files:
  - analytics/mem/mem/clickhouse_client.py
  - analytics/mem/mem/main.py
  - analytics/mem/tests/test_clickhouse_client.py
  - analytics/mem/README.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: 3ceae1d9029d
sessions: 2c8468fc-feea-4e48-bcf4-d9f603588e47
accepted_by: Marta
accepted_on: 2026-12-19
---
# El worker de episodios de Mem no puede leer trazas grandes (FINAL)

## Request
"hazlo": arreglar que el worker `mem-episodes` falle con trazas grandes. Con las trazas públicas `pub-exgentic-*` (≈11.500, mensajes enormes) el CronJob falla y no se crea ningún episodio de ellas, lo que puede bloquear también los de los demás agentes.

Diagnóstico (probado en solo lectura contra el clúster, 2026-12-19). La hipótesis inicial (los mensajes `gen_ai.*.messages` pesan demasiado) era **incorrecta**:

| Consulta | `final=1` (hoy) | `final=0` |
|---|---|---|
| `fetch_traces`, 5 y 20 trazas, **con** mensajes completos | falla (> 1 GB) | funciona, 0,1 s |
| `fetch_traces`, **sin** mensajes | falla | funciona |
| `fetch_pending_traces` (500 trazas) | falla (> 1 GB) | funciona, 7,5 s |
| `fetch_stale_traces` | funciona | funciona |

La causa es `final=1` (`DEDUPED`, ADR-099) sobre `otel_traces`: ClickHouse fusiona partes con filas enormes y supera el límite de 1 GB por consulta.

## Clarifications
- Q: ¿Cómo arreglo la lectura? (dos fases / recortar en SQL / subir el límite de ClickHouse) | A: Dos fases (elegido con la hipótesis de los mensajes, que las pruebas descartaron) | by: Marta
- Q: ¿Cómo lo pruebo? | A: Test con spans enormes + comprobación de solo lectura contra el clúster con las trazas `pub-*` (sin escribir nada en su base) | by: Marta
- Q: ¿El worker debe tolerar que una traza falle sin parar toda la pasada? | A: Sí, saltar y registrar | by: Marta
- Q: Las pruebas muestran que lo que revienta la memoria es `final=1`, no los mensajes. ¿Cómo lo arreglo? | A: Sin FINAL y duplicados por identidad (Recomendado) | by: Marta

## Target shape
`analytics/mem/mem/clickhouse_client.py`, antes y después:
```
ANTES  DEDUPED = {"final": 1} en fetch_pending_traces y fetch_traces
DESPUÉS
  fetch_pending_traces : sin final. Solo devuelve claves (servicio, experimento, traza):
                         un span duplicado no cambia el resultado, no hace falta deduplicar.
  fetch_traces         : sin final. Después de leer, se descarta el span repetido por su
                         identidad (ServiceName, ExperimentId, TraceId, SpanId), como pide
                         el ADR-099 («una fila por identidad»). La firma y TraceData no cambian.
  fetch_stale_traces / fetch_signals : sin cambios (tablas pequeñas)
```
`main.py`: si una tanda falla al leer, se registra un aviso con las claves y la pasada sigue; `run()` no se interrumpe y el código de salida indica que hubo tandas saltadas.

Comprobación: túnel de solo lectura al clúster; `fetch_pending_traces` y `fetch_traces` de trazas `pub-exgentic-v2-tau2_retail` terminan sin superar el límite.

## Decisions
- Quitar `final=1` de las dos lecturas de `otel_traces` y deduplicar por identidad en el worker (clarificación 4). Cambia la forma de leer, no el esquema ni el contrato: encaja con el ADR-099 (§3 admite «una subconsulta que mantenga una fila por identidad»).
- Test unitario de la deduplicación y de la forma de las consultas, más la comprobación de solo lectura (clarificación 2).
- Una tanda que falla no detiene la pasada (clarificación 3).
- No se aligeran los mensajes: las pruebas demuestran que no son la causa.

## Acceptance criteria
- [x] Los episodios que construye `build_episode` son idénticos antes y después con trazas normales | evidence: 60 trazas de `weather-assistant` recalculadas con el código nuevo frente a los episodios guardados por el código viejo: 60/60 idénticos en 10 campos (objetivo, respuesta, pasos, paso decisivo, resultado, valor, error, bucle, nº de chats y herramientas). El código viejo ya no puede leer ni estas trazas (falla > 1 GB), por eso la comparación es contra lo que guardó
- [x] Un span repetido (misma identidad) cuenta una sola vez (test) | evidence: `test_fetch_traces_keeps_one_row_per_span_identity` y `test_same_span_id_in_another_tenant_is_not_a_duplicate`
- [x] Ninguna consulta de `otel_traces` del worker usa `final=1` (test sobre las consultas) | evidence: `test_reads_of_otel_traces_do_not_use_final`
- [x] Una tanda que falla se salta y se registra; las demás se procesan (test) | evidence: `test_failed_batch_is_retried_one_by_one_and_bad_trace_is_skipped`, `test_healthy_batch_skips_nothing`, `test_pending_traces_skips_excluded_keys_and_overfetches`
- [x] Contra el clúster (solo lectura), `fetch_pending_traces` y `fetch_traces` de trazas `pub-exgentic-v2-tau2_retail` funcionan sin superar el límite de memoria | evidence: (con trazas de los cinco benchmarks `pub-exgentic-v2-*`, incluido tau2_retail) 500 pendientes en 13 s (appworld 117, tau2_retail 97, tau2_airline 95, browsecomp+ 93, swebench 55) y 100 episodios construidos en memoria en 2 s, 0 tandas fallidas; no se escribió nada
- [x] `uv run --extra test python -m pytest` y `ruff` en verde en `analytics/mem` | evidence: 36 passed; `ruff check mem/main.py tests/test_clickhouse_client.py` limpio (quedan 2 avisos antiguos de `clickhouse_client.py`, B023 y UP017, que no son de este cambio)

## Assumptions
- [x] Los duplicados sin fusionar son copias idénticas del mismo span (ADR-099), así que da igual cuál se conserve; se conserva el primero | confirmed: Marta 2026-12-19
- [x] `fetch_pending_traces` puede devolver una traza «cerrada» con un duplicado aún sin fusionar sin que cambie nada, porque solo mira `max(Timestamp)` y las claves | confirmed: Marta 2026-12-19
- [x] No se cambia `EPISODE_VERSION`: los episodios ya escritos siguen siendo válidos | confirmed: Marta 2026-12-19
- [x] No hace falta ADR: no cambia el almacén ni un contrato público; es una corrección de lectura dentro de un worker que el ADR-099 ya permite | confirmed: Marta 2026-12-19
- [x] La consulta de pendientes (7,5 s con 500 trazas) es aceptable para un CronJob cada 10 minutos; si no, se abre otra tarea | confirmed: Marta 2026-12-19
- [x] Salir con código 1 cuando se salta alguna traza hace que Kubernetes reintente el Job (hasta su límite de reintentos) y lo marque como fallido en cada pasada mientras esa traza siga sin poder leerse; es lo que describía la definición, y el trabajo útil (los demás episodios) se escribe antes de salir | confirmed: Marta 2026-12-19
- [x] Al reintentar una tanda fallida traza a traza, una tanda de 500 trazas puede costar hasta 500 consultas; solo ocurre cuando la lectura ya ha fallado | confirmed: Marta 2026-12-19

## Next step
Marta valida la rama `fix/mem-lighter-reads`; después `/confirm`, `/accept` y fusión. Tras desplegar la imagen `mem` (`make images`), comprobar que el CronJob `mem-episodes` ya no falla y que aparecen episodios de `pub-*`. Pendiente aparte: el resultado de esos episodios saldrá casi todo `ok` porque Mem no lee `dataset.success`.

## History
- 2026-12-19 creada y aprobada con el enfoque «dos fases».
- 2026-12-19 el diagnóstico cambió: las pruebas en solo lectura demuestran que la causa es `final=1`, no los mensajes; definición reescrita.
