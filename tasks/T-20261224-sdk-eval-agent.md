---
id: T-20261224-sdk-eval-agent
status: done
phase: "Fase 1.75: Evaluación"
depends_on: T-20261224-sdk-eval-judges
review: human
files:
  - sdk/python/memtrace/
  - sdk/python/tests/
  - sdk/python/CHANGELOG.md
  - sdk/typescript/src/
  - sdk/typescript/tests/
  - sdk/typescript/CHANGELOG.md
  - sdk/conformance/
  - docs-site/library/evaluation.md
  - docs/adrs/evaluation/adr-028-offline-evaluation-decoupled-sdk.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 635831b21a4e
sessions: 632938b3-4da8-4150-8c51-c461ba480c33
accepted_by: Marta
accepted_on: 2026-12-24
---
# Evaluadores de agente con trayectoria automática (tanda 3 de 3)

## Request
"me gustaria proporcionar mas tecnicas de evaluacion o metricas por defecto" y, ante las tres
propuestas: "Hazlos todos".

## Clarifications
- Q: ¿Cómo obtienen la trayectoria los evaluadores de agente? | A: Automático (Recomendado) | by: Marta
- Q: ¿Te valen ToolCalls, NoToolLoops, NoToolErrors, MaxSteps, MaxLatency y MaxTokens? | A: Sí (Recomendado) | by: Marta
- Q: ¿Cómo compara ToolCalls con lo esperado? | A: Configurable (Recomendado) | by: Marta
- Q: ¿Límite de coste o de tokens? | A: Límite de tokens (Recomendado) | by: Marta

## Target shape
```python
data = [{"input": "¿Tiempo en Vigo?",
         "metadata": {"expected_tools": [{"name": "get_weather", "arguments": {"city": "Vigo"}}]}}]

memtrace.init_tracer(service_name="my-agent")
evaluation.run_experiment(
    data=data, task=my_agent, name="v5",
    evaluators=[
        evaluation.ToolCalls(),                 # tool_calls       (ordered=False, strict=False)
        evaluation.NoToolLoops(max_repeats=3),  # no_tool_loops
        evaluation.NoToolErrors(),              # no_tool_errors
        evaluation.MaxSteps(10),                # max_steps
        evaluation.MaxLatency(seconds=5),       # max_latency
        evaluation.MaxTokens(2000),             # max_tokens
    ],
)
```
TypeScript: `toolCalls({ ordered, strict })`, `noToolLoops({ maxRepeats })`, `noToolErrors`,
`maxSteps(10)`, `maxLatency({ seconds: 5 })`, `maxTokens(2000)`.

Un evaluador propio recibe además `trajectory` (pasos de herramienta y LLM, tokens y duración).

## Decisions
- Trayectoria automática, nombres, comparación configurable y tokens en vez de coste (clarifications).
- El SDK recoge los spans que terminan dentro de cada ejemplo con un procesador en memoria, así vale para todos los frameworks y `trace_step`.
- `trajectory` es un argumento opcional nuevo de `Evaluator`; los evaluadores actuales no cambian. Se anota en ADR-028.

## Acceptance criteria
- [x] Los seis evaluadores dan las mismas notas en Python y TypeScript (escenario de conformidad) | evidence: `sdk/conformance/eval/agent.json` pasa en `test_eval_agent.py` y `eval-agent.test.ts`
- [x] Con un agente real trazado (`trace_step` y LangChain) se recogen herramientas, argumentos, errores y tokens | evidence: tests con `trace_step`/`traceStep` y herramientas reales de LangChain en ambos SDKs; en Python también la auto-instrumentación de LangChain (script aparte). No probado con un LLM real ni con OpenAI Agents o Pydantic AI
- [x] Sin trazado, los evaluadores que lo necesitan no dan nota y avisan una vez; `MaxLatency` funciona igual | evidence: tests `without_tracer_only_latency` en ambos SDKs
- [x] Los ejemplos en paralelo no mezclan pasos | evidence: test con 8 (Python) y 6 (TypeScript) ejemplos en paralelo
- [x] ruff, mypy y pytest en Python; typecheck, test y build en TypeScript, en verde | evidence: ruff y mypy limpios, pytest 491 passed 8 skipped; tsc limpio, vitest 155 passed 1 skipped, build OK
- [x] `docs-site/library/evaluation.md` los explica y `scripts/check-md-links.py` pasa | evidence: sección nueva; check-md-links OK

## Assumptions
- [x] `max_repeats` cuenta llamadas con el mismo nombre y los mismos argumentos; más de 3 es bucle | confirmed: Marta 2026-12-24
- [x] `MaxSteps` cuenta llamadas a herramientas y a LLM | confirmed: Marta 2026-12-24
- [x] Sin `expected_tools`, `tool_calls` no da nota; los argumentos esperados pueden ser un subconjunto de los reales (exactos con `strict=True`) | confirmed: Marta 2026-12-24
- [x] `MaxTokens` suma entrada y salida; sin datos de tokens no da nota | confirmed: Marta 2026-12-24
- [x] Con la captura de contenido desactivada no hay argumentos: `tool_calls` que los pida da error en ese ejemplo, y `no_tool_loops` compara solo nombres | confirmed: Marta 2026-12-24
- [x] Una herramienta trazada con `trace`/`traceStep` en TypeScript que recibe un único objeto se compara con ese objeto; con varios argumentos posicionales no se pueden comparar por nombre | confirmed: Marta 2026-12-24
- [x] Si se activan a la vez el callback de LangChain y la auto-instrumentación, cada herramienta cuenta dos veces (la documentación ya pedía usar solo uno) | confirmed: Marta 2026-12-24

## Next step
Marta prueba la rama `feat/sdk-eval-agent`; después fusión a main y tarea del panel.

## History
- 2026-12-24: definida tras las preguntas a Marta.
