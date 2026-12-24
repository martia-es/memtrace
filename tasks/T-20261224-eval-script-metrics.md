---
id: T-20261224-eval-script-metrics
status: done
phase: "Fase 1.75: Evaluación"
depends_on: T-20261224-sdk-release-050
files:
  - dashboard/src/domain/eval-script.ts
  - dashboard/src/ui/components/RunOfflineModal.vue
  - dashboard/src/ui/i18n/es.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/tests/
  - docs-site/library/evaluation.md
sessions: 632938b3-4da8-4150-8c51-c461ba480c33
approved_by: Marta
approved_on: 2026-12-24
fingerprint: a7ced89cd8e8
accepted_by: Marta
accepted_on: 2026-12-24
---
# Métricas nuevas en el script de «Run offline»

## Request
"Sí, también el panel": añadir las métricas nuevas al script de evaluación que genera la plataforma.

## Clarifications
- Q: ¿Añadimos las métricas nuevas al script del panel? | A: Sí, también el panel | by: Marta
- Q: ¿Preparo la maqueta con JSON válido, regex, número aproximado, latencia, relevancia, criterio propio y similitud? | A: ok | by: Marta
- Q: ¿Apruebas la maqueta (sin JsonSchema) para implementarla? | A: todo ok | by: Marta
- Q: El script instala desde PyPI y las métricas no estaban publicadas. ¿Qué hacemos? | A: Publicar 0.5.0 antes (Recomendado) | by: Marta

## Target shape
La maqueta «Proposal: Run offline with the new metrics» del artefacto de propuestas:
- Rules (sin clave): `exact_match`, `contains`, `is_json`, `regex_match` (campo patrón), `numeric_close` (campo margen), `max_latency` (campo segundos).
- LLM judge (`ANTHROPIC_API_KEY`): `Correctness`, `relevance`, criterio propio (nombre, texto y sí/no o 1-5).
- Embeddings (`OPENAI_API_KEY`): `similarity`.
- El script instala `memtrace-ai[eval]>=0.5` y el `.env` pide solo las claves que hagan falta.

## Decisions
- Casillas, parámetros y grupos como en la maqueta (clarifications).
- Se usan solo los componentes de `dashboard/src/ui/components/`.

## Acceptance criteria
- [x] Cada casilla genera el evaluador correcto y el script resultante es Python válido | evidence: tests/domain/eval-script.test.ts; un script con las 10 métricas, comillas, `\` y ñ compila y se ejecuta
- [x] Un script con las métricas nuevas se ejecuta contra la 0.5.0 local sin errores de importación ni de nombres | evidence: ejecutado con memtrace-ai 0.5.0 de PyPI (datos locales, juez y embeddings simulados): 10 puntuaciones, sin errores de importación ni de nombres
- [x] typecheck, test y build del dashboard en verde | evidence: typecheck sin errores, 1235 tests en 142 ficheros, build ok
- [ ] Visto en el navegador, en español e inglés (pendiente: la extensión del navegador no está conectada; lo mira Marta)

## Assumptions
- [x] Un solo criterio propio por script; el nombre se limita a letras, números y `_` | confirmed: Marta 2026-12-24
- [x] Valores por defecto: patrón vacío (obligatorio), margen 0, 5 segundos; si falta un dato, no se puede descargar | confirmed: Marta 2026-12-24
- [x] Sigue marcada solo `exact_match` al abrir | confirmed: Marta 2026-12-24

## Next step
Marta revisa la ventana en http://localhost:5188 (ES y EN) y valida la rama `feat/eval-script-metrics`.

## History
- 2026-12-24: definida.
