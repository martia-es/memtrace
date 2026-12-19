---
id: T-20261218-import-agent-traces
status: done
phase: Tooling (pruebas locales con datos públicos)
files:
  - scripts/import_agent_traces.py
  - scripts/tests/test_import_agent_traces.py
approved_by: Marta
approved_on: 2026-12-19
fingerprint: b4610e10dfe6
sessions: 13eb8eb6-2f0f-4a88-b77f-8bcc64cb9ce2
accepted_by: Marta
accepted_on: 2026-12-19
---
# Importar datasets públicos de trazas de agentes en el ClickHouse local

## Request
«Un script que lo vuelque todo en mi ClickHouse y que sean organizaciones diferentes. Cada dataset que vaya a una organización diferente.» Solo para pruebas en local: no se sube ni se publica en ningún sitio, así que las licencias no importan.

## Clarifications
- Q: ¿Qué datasets importo? | A: Exgentic v2, Exgentic v1 y smoltrace (TRAIL se queda fuera: es restringido y pide token) | by: Marta
- Q: ¿Cuánto cargo por defecto? | A: Todo desde el principio | by: Marta
- Q: ¿Cómo organizo cada dataset en MemTrace? | A: 1 organización por dataset, 1 experimento por benchmark | by: Marta
- Q: ¿Cómo trato las fechas (TTL de 30 días y el dashboard consulta como máximo 30)? | A: Moverlas a los últimos días conservando el orden | by: Marta

## Target shape
```
scripts/
  import_agent_traces.py          # nuevo
  tests/test_import_agent_traces.py
```
Uso (igual que `load-testing/seed_read_data.py`):
```
python3 scripts/import_agent_traces.py --owner-email tu@correo   # descarga y carga los 3 datasets
python3 scripts/import_agent_traces.py --owner-email tu@correo --dataset smoltrace --limit 50
python3 scripts/import_agent_traces.py --clean                   # borra solo lo que importó
```
Resultado en MemTrace:
| Organización | Experimentos (uno por benchmark) | Origen |
|---|---|---|
| `Exgentic v2 (dataset público)` | appworld, swebench, browsecomp, tau2-airline, tau2-retail, tau2-telecom | `Exgentic/agent-llm-traces-v2`, 10.056 ejecuciones |
| `Exgentic v1 (dataset público)` | los mismos benchmarks que traiga v1 | `Exgentic/agent-llm-traces`, 1.781 ejecuciones |
| `smoltrace (dataset público)` | uno solo (el dataset no trae benchmark) | `kshitijthakkar/smoltrace-traces-…`, 15 trazas |

Cada ejecución del dataset = una traza (`TraceId` del dataset). Los spans se escriben directo en `memtrace.otel_traces` (como `seed_read_data.py`), con `ServiceName` y `memtrace.experiment_id` del experimento. Fechas: todas las de un dataset se desplazan para que la más reciente sea «ahora» y la más antigua quede dentro de los últimos ~29 días, conservando el orden y las duraciones.

## Decisions
- Un solo script en `scripts/`, sin dependencias nuevas en el repo: usa `kubectl` (Postgres y ClickHouse del clúster local) como `load-testing/load_gate.py` y lee los ficheros parquet de Hugging Face (suposición: ver Assumptions).
- Carga por lotes pequeños con pausa, porque ClickHouse local tiene tope de memoria y cada span de Exgentic v2 pesa cientos de KB (se reenvía todo el contexto en cada turno).
- `--clean` borra por organización/experimento creados por el script, nunca por nombre genérico, y no toca nada más.

## Acceptance criteria
- [x] `--dataset smoltrace` crea la organización y sus trazas, y se ven en el dashboard | evidence: la API real (sesión temporal de Marta, ya borrada) lista los 13 experimentos importados y devuelve conversaciones de smoltrace y de Exgentic v2 swebench; ClickHouse: 15 trazas / 279 spans / 15 raíces. La vista en el navegador queda en el plan de pruebas
- [x] `--clean` deja el clúster como estaba (organizaciones, experimentos, spans y tablas derivadas) | evidence: tras `--clean`, spans `pub-%` = 0, `conversation_time_range` = 0, organizaciones y experimentos importados = 0
- [x] Cada dataset aparece en una organización distinta, con un experimento por benchmark | evidence: Postgres: Exgentic v1 = 6 experimentos, Exgentic v2 = 6, smoltrace = 1
- [x] Las fechas caen en los últimos 30 días y conservan el orden | evidence: spans entre 2026-11-19 y 2026-12-18; test de `placement` (rango corto y largo, orden y duraciones)
- [x] Volver a ejecutar sin `--clean` avisa y no duplica nada | evidence: segunda ejecución de smoltrace: «ya existe esa organización» y no escribe
- [x] Tests del script pasan | evidence: `python3 -m pytest scripts/tests -q` → 8 passed; `ruff check` limpio
- [x] Importación completa | evidence: 10.056 + 1.781 + 15 trazas, 291.641 spans, una raíz por traza en todos los experimentos; 3,71 GiB en disco (35 GiB sin comprimir)

## Assumptions
- [x] El script se llama `scripts/import_agent_traces.py` y no se documenta en `docs-site/` (es herramienta local, no de usuario) | confirmed: Marta 2026-12-19
- [x] El dueño de cada organización es un usuario que ya existe en el Postgres local, indicado con `--owner-email` (obligatorio, sin valor por defecto) | confirmed: Marta 2026-12-19
- [x] Los spans de Exgentic no traen span raíz (solo llamadas al modelo): el script añade un span raíz `invoke_agent` por ejecución, con `score`, `success`, `status` y coste del agente como atributos `dataset.*` (solo `memtrace.step_type`, `memtrace.input` y `memtrace.output` llevan el prefijo `memtrace.`) | confirmed: Marta 2026-12-19
- [x] Se leen los parquet de Hugging Face con `pyarrow`, instalado a mano en un entorno virtual aparte (no se añade a `pyproject.toml`) | confirmed: Marta 2026-12-19
- [x] Los datos se escriben directo en ClickHouse; los totales por hora (`overview_hours`) se rellenan por el mecanismo existente de «horas sucias» | confirmed: Marta 2026-12-19
- [x] El `ServiceName` de cada experimento lleva el prefijo `pub-<dataset>-` (p. ej. `pub-exgentic-v2-appworld`) para no chocar con agentes reales y poder borrar solo lo importado | confirmed: Marta 2026-12-19
- [x] Las fechas conservan el orden real de los inicios de ejecución; si el rango original supera 29 días se reparte en proporción, y dentro de cada ejecución se conservan las duraciones | confirmed: Marta 2026-12-19
- [x] Los eventos de los spans (`events` de Exgentic) no se importan; el rol de `--owner-email` en cada experimento es `technical` | confirmed: Marta 2026-12-19

## Next step
Marta mira las organizaciones en el dashboard, luego `/confirm`, `/accept` y fusión a main. Aviso: el TTL de 30 días borra los días más antiguos poco a poco; para repoblar, `--clean` y volver a importar (las descargas quedan en `~/.cache/memtrace-agent-traces`). Pendiente (backlog, no hecho): v1 y v2 comparten benchmarks, así que sus trazas se parecen.

## History
- 2026-12-18 · Definición creada tras la ronda de preguntas con Marta.
