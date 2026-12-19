---
id: T-20261219-agents-self-outcome
status: in_progress
phase: Mem (2.0 Observar, fuente del resultado en los agentes de ejemplo)
depends_on: T-20261219-mem-outcome-signal
review: human
files:
  - weather_assistant/app/outcome.py
  - weather_assistant/app/agents/assistant.py
  - weather_assistant/app/api/routes.py
  - weather_assistant/evals/run_eval.py
  - weather_assistant/tests/
  - weather_assistant/README.md
  - rag_assistant/app/outcome.py
  - rag_assistant/app/agents/assistant.py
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

## Target shape
Hoy el agente devuelve texto. Después devuelve la respuesta y su propia valoración en la misma llamada, y la ruta `/chat` escribe la nota en el span `conversation_turn`:

```python
# app/outcome.py (uno en weather_assistant y otro en rag_assistant)
class AgentReply(BaseModel):
    reply: str = Field(description="Respuesta para la persona.")
    solved: bool = Field(description="true si la respuesta resuelve lo que pidió con datos de las herramientas; "
                                     "false si no pudiste, no encontraste datos o dudas.")

def report_outcome(reply: AgentReply) -> None:
    trace.get_current_span().set_attribute("memtrace.outcome", "success" if reply.solved else "failure")
```

```python
# app/agents/assistant.py                      # app/api/routes.py (dentro del span conversation_turn)
Agent(..., output_type=AgentReply)             result = await state.agent.run(...)
                                               report_outcome(result.output)
                                               return ChatResponse(reply=result.output.reply, ...)
```

Qué se ve en MemTrace: cada turno que llega al agente lleva `memtrace.outcome` en `conversation_turn` y Mem lo recoge como `ok` o `failed`. Un turno que el guardarraíl bloquea no pasa por el agente: no lleva nota y queda `unknown`.

Fuera de `app/`: los evals (`evals/run_eval.py`) y los tests que leían `result.output` como texto pasan a leer `result.output.reply`. La respuesta que ve el usuario (`ChatResponse.reply`) no cambia.

## Decisions
- **Autoevaluación en la misma llamada**, con salida estructurada del modelo (`reply` + `solved`) y sin juez aparte: no cuesta una petición extra, que es lo que limita el plan gratuito de Groq (100 al día por modelo) — clarification 2. Un modelo suele puntuarse bien a sí mismo; por eso las contradicciones (error, bucle o 👎 en la misma traza) las marca Mem como `suspect/outcome_conflict` y no se resuelven solas.
- El criterio de `solved` va en la descripción del campo, no en el prompt: el prompt de cada agente vive en el registro de MemTrace y no se toca — assumption.
- Un módulo `outcome.py` por agente, duplicado a propósito, como ya lo están `sessions.py`, `config.py` o `prompt_registry.py`; sin tocar el SDK ni su contrato — clarification 3.
- Se escribe en `conversation_turn` porque es el span raíz de la traza (sin padre), que es donde Mem busca el atributo.
- Todas las respuestas que llegan al agente llevan nota — clarification 4.

## Acceptance criteria
- [x] En `weather_assistant` y `rag_assistant`, un turno resuelto escribe `memtrace.outcome=success` y uno no resuelto `failure` en el span `conversation_turn` | evidence: `test_the_agents_own_verdict_is_written_on_the_root_span` en `tests/test_outcome.py` de cada agente (exportador en memoria; el span raíz es `conversation_turn`)
- [x] Un turno bloqueado por el guardarraíl no escribe nota | evidence: `test_a_blocked_turn_carries_no_note` en los dos agentes
- [x] `ChatResponse.reply` sigue siendo texto plano igual que antes; ni el dashboard ni el cliente del chat cambian | evidence: las rutas devuelven `result.output.reply`; tests de `/api/chat` en verde y ningún cambio en `schemas.py` ni `static/`
- [x] Los tests y los evals de los dos agentes están en verde con la salida nueva | evidence: weather 128 passed, rag 122 passed; `evals/run_eval.py` de los dos lee `.output.reply` (los evals reales con LLM no se ejecutan sin clave de Groq)
- [x] Con un modelo de prueba que dice `solved=false`, la traza exportada lleva `memtrace.outcome=failure` en el span raíz (test con exportador en memoria) | evidence: caso `(False, "failure")` de `test_the_agents_own_verdict_is_written_on_the_root_span`; además comprobado que la salida estructurada no añade ningún span de herramienta (`chat`, `invoke_agent`, `conversation_turn`)
- [ ] Un modelo real de Groq (gpt-oss o qwen) rellena `solved` sin fallar la salida estructurada: probado con unas pocas preguntas contra el agente en marcha, y la nota aparece en la traza de tu ClickHouse
- [ ] README de cada agente explica qué es `solved` y cómo se ve en Mem

## Assumptions
- [ ] Si el modelo no consigue devolver la salida estructurada, Pydantic AI reintenta como con cualquier otro error de validación; no se añade un camino alternativo
- [ ] Un turno bloqueado por el guardarraíl queda sin nota (`unknown`), porque el agente no se ejecutó
- [ ] La frase que define `solved` está en español, como el resto de los textos de los agentes
- [ ] `docs-site/` no cambia: la guía de Mem ya documenta `memtrace.outcome`

## Next step
Pedir `/approve T-20261219-agents-self-outcome`; después, implementar en el worktree `feat/agents-self-outcome`.

## History
- 2026-12-19: definición creada tras las respuestas de Marta.
