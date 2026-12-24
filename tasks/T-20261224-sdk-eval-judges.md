---
id: T-20261224-sdk-eval-judges
status: done
phase: "Fase 1.75: Evaluación"
depends_on: T-20261224-sdk-eval-deterministic
review: human
files:
  - sdk/python/memtrace/application/evaluators/
  - sdk/python/memtrace/adapters/outbound/llm/
  - sdk/python/memtrace/adapters/inbound/evaluation/judges/__init__.py
  - sdk/python/tests/
  - sdk/python/CHANGELOG.md
  - sdk/typescript/src/
  - sdk/typescript/tests/
  - sdk/typescript/CHANGELOG.md
  - sdk/conformance/
  - docs-site/library/evaluation.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 8470d14dca2a
sessions: 632938b3-4da8-4150-8c51-c461ba480c33
accepted_by: Marta
accepted_on: 2026-12-24
---
# Jueces LLM: criterio libre, escala, relevancia, precisión del contexto y cliente OpenAI (tanda 2 de 3)

## Request
"me gustaria proporcionar mas tecnicas de evaluacion o metricas por defecto" y, ante las tres
propuestas: "Hazlos todos".

## Clarifications
- Q: ¿Cómo quieres validar los tres bloques? | A: Por tandas (Recomendado) | by: Marta
- Q: Juez de 1 a 5, ¿qué número se guarda? | A: De 0 a 1 (Recomendado) | by: Marta
- Q: ¿Te valen Criteria, Relevance y ContextPrecision? | A: Sí (Recomendado) | by: Marta
- Q: ¿Qué jueces puntúan con escala? | A: Eliges en Criteria (Recomendado) | by: Marta
- Q: ¿De dónde saca ContextPrecision los fragmentos? | A: Automático (Recomendado) | by: Marta
- Q: ¿Qué modelo usa OpenAIJudgeClient por defecto? | A: Obligatorio indicarlo (Recomendado) | by: Marta

## Target shape
```python
from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_client import OpenAIJudgeClient

client = OpenAIJudgeClient(model="llama3.1", base_url="http://localhost:11434/v1")
evaluation.run_experiment(
    data=data, task=my_agent, name="v4",
    evaluators=[
        evaluation.judges.Criteria(name="tono_amable", criteria="La respuesta es amable", client=client),  # sí/no
        evaluation.judges.Criteria(name="claridad", criteria="Se entiende a la primera", scale=True, client=client),  # 0..1
        evaluation.judges.Relevance(client=client),          # relevance          0..1
        evaluation.judges.ContextPrecision(client=client),   # context_precision  0..1
    ],
)
```
TypeScript: `evaluation.judges.Criteria({ name, criteria, scale, client })`, `Relevance({ client })`,
`ContextPrecision({ client })`, `new evaluation.judges.OpenAIJudgeClient({ model, baseUrl })`
(misma forma de construir que los jueces actuales).

## Decisions
- Nombres, escala opcional en `Criteria`, `Relevance` siempre con escala, fragmentos automáticos y modelo obligatorio (clarifications).
- `Correctness` y `Faithfulness` no cambian: mismas notas y mismo `judge_prompt_hash`.
- La paridad (notas y hashes) se fija en `sdk/conformance/eval/` (ADR-095).

## Acceptance criteria
- [x] Los tres jueces y `OpenAIJudgeClient` existen en Python y TypeScript, con las mismas notas y hashes en conformidad | evidence: `sdk/conformance/eval/judges.json` pasa en `test_eval_judges_new.py` y `eval-judges.test.ts`
- [x] Los hashes de `Correctness` y `Faithfulness` no cambian | evidence: `judge-score.json` y `judge-prompt-hash.json` sin tocar y en verde en ambos SDKs
- [x] `OpenAIJudgeClient` funciona contra un servidor compatible con OpenAI | evidence: tests con transporte simulado en ambos SDKs y ejecución real en Python contra un servidor local falso (relevance 0.75); no probado contra OpenAI ni Ollama
- [x] ruff, mypy y pytest en Python; typecheck, test y build en TypeScript, en verde | evidence: ruff y mypy limpios, pytest 463 passed 8 skipped; tsc limpio, vitest 151 passed 1 skipped, build OK
- [x] `docs-site/library/evaluation.md` explica cada juez y `scripts/check-md-links.py` pasa | evidence: sección nueva; check-md-links OK

## Assumptions
- [x] La escala se pide al modelo como entero de 1 a 5 y se guarda como `(n-1)/4`, con comentario `4/5: motivo`; otro valor es error del ejemplo | confirmed: Marta 2026-12-24
- [x] `ContextPrecision` hace una sola llamada por ejemplo; nota = fragmentos útiles / recuperados; sin fragmentos no da nota | confirmed: Marta 2026-12-24
- [x] Los jueces nuevos aceptan la respuesta JSON envuelta en bloques ``` (habitual en modelos locales); `Correctness` y `Faithfulness` siguen igual | confirmed: Marta 2026-12-24
- [x] `OpenAIJudgeClient` llama por HTTP a `/chat/completions`, sin el paquete `openai`, y lee `OPENAI_API_KEY` y `OPENAI_BASE_URL` | confirmed: Marta 2026-12-24
- [x] `Criteria` sí/no exige `true`/`false` de verdad (un texto "false" es error); el cliente no envía `temperature` ni `max_tokens` | confirmed: Marta 2026-12-24

## Next step
Marta prueba la rama `feat/sdk-eval-judges`; después fusión a main y tanda 3 (agente).

## History
- 2026-12-24: definida tras las preguntas a Marta.
