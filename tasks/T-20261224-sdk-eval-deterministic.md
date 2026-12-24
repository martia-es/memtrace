---
id: T-20261224-sdk-eval-deterministic
status: done
phase: "Fase 1.75: Evaluación"
review: human
files:
  - sdk/python/memtrace/application/evaluators/
  - sdk/python/memtrace/ports/outbound/evaluation.py
  - sdk/python/memtrace/adapters/outbound/llm/
  - sdk/python/memtrace/adapters/inbound/evaluation/__init__.py
  - sdk/python/tests/
  - sdk/python/pyproject.toml
  - sdk/python/uv.lock
  - sdk/python/CHANGELOG.md
  - sdk/typescript/src/
  - sdk/typescript/tests/
  - sdk/typescript/package.json
  - sdk/typescript/package-lock.json
  - sdk/typescript/CHANGELOG.md
  - sdk/conformance/
  - docs-site/library/evaluation.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 04e4c2d7fbff
sessions: 632938b3-4da8-4150-8c51-c461ba480c33
accepted_by: Marta
accepted_on: 2026-12-24
---
# Evaluadores sin juez: JSON, esquema, regex, números y similitud (tanda 1 de 3)

## Request
"me gustaria proporcionar mas tecnicas de evaluacion o metricas por defecto" y, ante las tres
propuestas (agente, jueces, sin LLM): "Hazlos todos".

Plan acordado: tres tandas (1: esta; 2: jueces; 3: agente, con la trayectoria recogida
automáticamente) y, al final, las métricas nuevas en el script que genera el panel.

## Clarifications
- Q: ¿Cómo obtienen la trayectoria los evaluadores de agente (tanda 3)? | A: Automático (Recomendado) | by: Marta
- Q: ¿Cómo quieres validar los tres bloques? | A: Por tandas (Recomendado) | by: Marta
- Q: Juez de 1 a 5 (tanda 2), ¿qué número se guarda? | A: De 0 a 1 (Recomendado) | by: Marta
- Q: ¿Añadimos las métricas nuevas al script del panel? | A: Sí, también el panel | by: Marta
- Q: ¿Cuándo el panel? | A: Al final (Recomendado) | by: Marta
- Q: ¿Te valen IsJson, JsonSchema, RegexMatch, NumericClose y Similarity (camelCase en TypeScript)? | A: Sí (Recomendado) | by: Marta
- Q: ¿Cómo validamos contra un esquema? | A: Librería opcional (Recomendado) | by: Marta
- Q: ¿Cómo se calcula la similitud? | A: Con embeddings | by: Marta
- Q: ¿Qué proveedor de embeddings traemos? | A: Compatible con OpenAI (Recomendado) | by: Marta

## Target shape
```python
from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_embeddings import OpenAIEmbeddingClient

evaluation.run_experiment(
    data=data, task=my_agent, name="v3",
    evaluators=[
        evaluation.IsJson(),                        # is_json        boolean
        evaluation.JsonSchema(schema),              # json_schema    boolean
        evaluation.RegexMatch(r"\d{5}"),            # regex_match    boolean
        evaluation.NumericClose(tolerance=0.01),    # numeric_close  boolean
        evaluation.Similarity(client=OpenAIEmbeddingClient()),  # similarity  0..1
    ],
)
```
TypeScript: `evaluation.isJson`, `jsonSchema(schema)`, `regexMatch(/\d{5}/)`,
`numericClose({ tolerance: 0.01 })`, `similarity({ client: new OpenAIEmbeddingClient() })`.

`EmbeddingClient` es un puerto nuevo (`embed(texts) -> vectores`); el usuario puede traer el suyo.

## Decisions
- Los cinco evaluadores, sus nombres, `jsonschema`/`ajv` opcionales y embeddings compatibles con OpenAI (clarifications).
- Puerto `EmbeddingClient` igual que `LLMClient`: clase abstracta en `ports/outbound`.
- La paridad se fija con un escenario nuevo en `sdk/conformance/eval/` (ADR-095).

## Acceptance criteria
- [x] Los cinco evaluadores existen en Python y TypeScript y dan las mismas notas en el escenario de conformidad | evidence: `sdk/conformance/eval/deterministic.json` (19 casos) pasa en `test_eval_deterministic.py` y `eval-deterministic.test.ts`
- [x] Sin el paquete del esquema, `JsonSchema` falla con un error que dice qué instalar | evidence: test en Python simulando la falta de `jsonschema`; en TS no probado desinstalando `ajv`, solo leído en el código
- [x] `Similarity` funciona contra un servidor compatible con OpenAI (`base_url` configurable) y con un cliente propio | evidence: tests en ambos SDKs y ejecución real en Python contra un servidor local falso (similarity 0.999); no probado contra OpenAI
- [x] ruff, mypy y pytest en Python; typecheck, test y build en TypeScript, en verde | evidence: ruff y mypy limpios, pytest 454 passed 8 skipped; tsc limpio, vitest 148 passed 1 skipped, build OK
- [x] `docs-site/library/evaluation.md` explica cada evaluador y `scripts/check-md-links.py` pasa | evidence: sección nueva; "OK: 310 Markdown files, no broken relative links"

## Assumptions
- [x] El cliente de embeddings habla HTTP directo (httpx / fetch), sin el paquete `openai`; lee `OPENAI_API_KEY` y `OPENAI_BASE_URL`; modelo por defecto `text-embedding-3-small` | confirmed: Marta 2026-12-24
- [x] `IsJson` exige que todo el texto sea JSON (sin bloques ``` alrededor); un dict o lista cuenta como válido | confirmed: Marta 2026-12-24
- [x] Sin `expected_output`, `numeric_close` y `similarity` dan false / no dan nota: `numeric_close` false con comentario (como `exact_match`), `similarity` sin nota | confirmed: Marta 2026-12-24
- [x] `NumericClose` usa tolerancia absoluta (0 por defecto) y entiende números escritos como texto | confirmed: Marta 2026-12-24
- [x] `similarity` es el coseno recortado a 0..1; una salida vacía puntúa 0 sin llamar al proveedor | confirmed: Marta 2026-12-24
- [x] `numeric_close` suma un margen de 1e-9 para el redondeo binario | confirmed: Marta 2026-12-24
- [x] En TypeScript `ajv` es peer dependency opcional y, si falta, el error aparece al evaluar, no al crear el evaluador | confirmed: Marta 2026-12-24
- [x] `regex_match` compara las salidas que no son texto como JSON compacto | confirmed: Marta 2026-12-24

## Next step
Marta prueba la rama `feat/sdk-eval-deterministic` y da su visto bueno; después fusión a main y tanda 2 (jueces).

## History
- 2026-12-24: definida tras las preguntas a Marta.
