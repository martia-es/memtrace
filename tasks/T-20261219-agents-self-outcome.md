---
id: T-20261219-agents-self-outcome
status: definition
phase: Mem (2.0 Observar, fuente del resultado en los agentes de ejemplo)
depends_on: T-20261219-mem-outcome-signal
review: human
files:
  - weather_assistant/app/outcome.py
  - weather_assistant/app/agents/assistant.py
  - weather_assistant/app/agents/deps.py
  - weather_assistant/app/api/routes.py
  - weather_assistant/evals/run_eval.py
  - weather_assistant/tests/
  - weather_assistant/README.md
  - rag_assistant/app/outcome.py
  - rag_assistant/app/agents/assistant.py
  - rag_assistant/app/agents/deps.py
  - rag_assistant/app/api/routes.py
  - rag_assistant/evals/run_eval.py
  - rag_assistant/tests/
  - rag_assistant/README.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: ae4efc0dc9ac
sessions: 2c8468fc-feea-4e48-bcf4-d9f603588e47
---
# Los agentes weather y rag (Vueling) envían su propia nota de resultado a Mem

## Request
Marta: "Ahora lo que necesito es que en los agentes que tengo (weather y vueling) que el agente (u otro agente mas barato) mande la evaluacion no?"

Contexto: desde `T-20261219-mem-outcome-signal`, Mem lee `memtrace.outcome` (`success` o `failure`) del span raíz de la traza, y una traza sin ninguna señal queda `unknown` y no entra en Descubrir. Hoy ninguno de los dos agentes envía esa nota, así que todos sus episodios nuevos salen `unknown`.

## Clarifications
- Q: ¿Dónde está el agente de Vueling? | A: `rag_assistant` no? (es `rag_assistant/`, el asistente de FAQs con RAG; el span raíz del turno es `conversation_turn`, igual que en weather) | by: Marta
- Q: ¿Quién decide si la respuesta fue correcta? | A: El propio agente se autoevalúa (la misma llamada devuelve la respuesta y si la resolvió, sin petición extra) | by: Marta
- Q: ¿Dónde va el código que calcula y envía la nota? | A: En cada agente (Recomendado): un módulo propio en cada `app/`, sin tocar el SDK | by: Marta
- Q: ¿En qué respuestas se evalúa? | A: En todas (Recomendado) | by: Marta
- Q: Con Groq real, devolver la respuesta y `solved` como salida estructurada rompe 1 o 2 de cada 8 preguntas (error 500 en el chat; sin el cambio, 8 de 8 funcionan). ¿Cómo seguimos? | A: Herramienta report_outcome (Recomendado): la respuesta sigue siendo texto y el modelo llama a `report_outcome(solved)` al final; si no la llama, el turno queda sin nota pero el usuario recibe su respuesta | by: Marta

## Target shape
La respuesta del agente sigue siendo texto (`output_type=str`). Se le añade una herramienta `report_outcome(solved)` que el modelo llama al final con su valoración. La herramienta guarda el valor en las dependencias del turno y la ruta `/chat` lo escribe en el span `conversation_turn`:

```python
# app/outcome.py (uno en weather_assistant y otro en rag_assistant)
OUTCOME_INSTRUCTIONS = ("Cuando termines de responder, llama una vez a report_outcome: solved=true si resolviste lo que "
                        "pidió la persona con datos de las herramientas; solved=false si no pudiste, no encontraste datos o dudas.")

async def report_outcome(ctx: RunContext[AssistantDeps], solved: bool) -> str:
    """Anota si resolviste la petición de la persona."""
    ctx.deps.solved = solved
    return "ok"

def write_outcome(solved: bool | None) -> None:       # None: el modelo no llamó a la herramienta
    if solved is not None: trace.get_current_span().set_attribute("memtrace.outcome", "success" if solved else "failure")
```

```python
# app/agents/assistant.py                                  # app/api/routes.py (dentro del span conversation_turn)
Agent(..., tools=[*tools, report_outcome],                 deps = AssistantDeps(...)
      instructions=[prompt, OUTCOME_INSTRUCTIONS])         result = await state.agent.run(..., deps=deps)
                                                           write_outcome(deps.solved)
                                                           return ChatResponse(reply=result.output, ...)
```

`AssistantDeps` (`app/agents/deps.py`) gana un campo `solved: bool | None = None`. Las instrucciones de la nota se añaden **aparte** del prompt, así que valen aunque el prompt venga del registro de MemTrace.

Qué se ve en MemTrace: un turno en el que el modelo llama a la herramienta lleva `memtrace.outcome` en `conversation_turn` y Mem lo recoge como `ok` o `failed`. Cada traza gana un paso `report_outcome` (span `execute_tool`). Un turno que el guardarraíl bloquea, o en el que el modelo no llama a la herramienta, no lleva nota y queda `unknown`. Los evals y los tests no cambian la forma de leer la respuesta: sigue siendo texto.

## Decisions
- **Autoevaluación con una herramienta `report_outcome`** que el modelo llama dentro de la misma ejecución, sin juez aparte: no cuesta una petición extra de Groq (100 al día por modelo) — clarification 2 y 5. La salida estructurada (`reply` + `solved`) se probó y se descartó: con Groq real rompía 1 o 2 de cada 8 chats (error 400 de `gpt-oss-20b` «output_parse_failed» o «Exceeded maximum output retries» con qwen), frente a 8 de 8 sin el cambio. Con la herramienta, si el modelo no la llama el usuario recibe igual su respuesta y el turno queda `unknown`.
- Un modelo suele puntuarse bien a sí mismo; por eso las contradicciones (error, bucle o 👎 en la misma traza) las marca Mem como `suspect/outcome_conflict` y no se resuelven solas.
- El criterio de `solved` va en unas instrucciones fijas (`OUTCOME_INSTRUCTIONS`) que se añaden al prompt; el prompt de cada agente vive en el registro de MemTrace y no se toca — assumption.
- El paso `report_outcome` aparece en las trazas y en los episodios de Mem. Ignorarlo en Mem (que no cuente como paso ni como herramienta) queda como pendiente de otra tarea: `analytics/mem` no está en esta.
- Un módulo `outcome.py` por agente, duplicado a propósito, como ya lo están `sessions.py`, `config.py` o `prompt_registry.py`; sin tocar el SDK ni su contrato — clarification 3.
- Se escribe en `conversation_turn` porque es el span raíz de la traza (sin padre), que es donde Mem busca el atributo.
- Todas las respuestas que llegan al agente llevan nota — clarification 4.

## Acceptance criteria
- [ ] En `weather_assistant` y `rag_assistant`, si el modelo llama a `report_outcome(solved=true)` el span `conversation_turn` lleva `memtrace.outcome=success`, y con `solved=false`, `failure` (test con exportador en memoria)
- [ ] Si el modelo no llama a `report_outcome`, o el guardarraíl bloquea el turno, no hay nota y el usuario recibe su respuesta igual
- [ ] `ChatResponse.reply` sigue siendo texto plano igual que antes; ni el dashboard ni el cliente del chat cambian
- [ ] Las instrucciones de la nota se añaden aunque el prompt venga del registro de MemTrace
- [ ] Los tests y los evals de los dos agentes están en verde
- [ ] Con Groq real (`gpt-oss-20b`, `gpt-oss-120b` y `qwen3.8-27b`), las 8 preguntas de la prueba dan 200 en cada modelo (como antes del cambio) y la nota aparece en las trazas de tu ClickHouse; se anota cuántas veces el modelo llama a la herramienta
- [ ] README de cada agente explica qué es `report_outcome` y cómo se ve en Mem

## Assumptions
- [ ] Si el modelo llama varias veces a `report_outcome`, vale la última llamada
- [ ] Un turno bloqueado por el guardarraíl queda sin nota (`unknown`), porque el agente no se ejecutó
- [ ] La frase que define `solved` (`OUTCOME_INSTRUCTIONS`) está en español, como el resto de los textos de los agentes
- [ ] `docs-site/` no cambia: la guía de Mem ya documenta `memtrace.outcome`

## Next step
Pedir `/approve T-20261219-agents-self-outcome` otra vez (el diseño cambió); después, rehacer la implementación del commit `0f1fe26` (salida estructurada) con la herramienta `report_outcome`, en el worktree `feat/agents-self-outcome`.

## History
- 2026-12-19: definición creada tras las respuestas de Marta.
- 2026-12-19: implementada con salida estructurada (commit `0f1fe26`); con Groq real falló 1-2 de cada 8 chats (gpt-oss-20b 6/8, gpt-oss-120b 7/8, qwen 7/8, frente a 8/8 sin el cambio). Marta eligió la herramienta `report_outcome`; la tarea vuelve a definición.
