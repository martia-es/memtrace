---
id: T-20261218-mem-real-traffic
status: done
phase: Mem (2.1 Descubrir, validación con tráfico real)
review: human
files:
  - weather_assistant/scripts/generate_traffic.py
  - weather_assistant/tests/test_generate_traffic.py
  - weather_assistant/pyproject.toml
  - weather_assistant/uv.lock
  - weather_assistant/README.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 9a22f1527284
sessions: 2c8468fc-feea-4e48-bcf4-d9f603588e47
accepted_by: Marta
accepted_on: 2026-12-18
---
# Generador de tráfico para validar Mem con un modelo gratuito de Groq

## Request
"Es que no tengo muchos más datos y LLM con el que probar (no dinero). ¿Cómo podemos probar esto bien?" → script que lance preguntas variadas a `weather_assistant` con un modelo gratuito de Groq, ajustado al límite del plan, para acumular episodios reales y ver qué descubre Mem.

## Clarifications
- Q: ¿Dónde mando las trazas que genere el script? | A: Mismo `weather-assistant` (se suman a sus 204 episodios) | by: Marta
- Q: ¿Dónde pongo el script? | A: `weather_assistant/scripts/` | by: Marta
- Q: ¿Cómo cubro el límite del plan gratuito de Groq? | A: Pausa fija + reintento | by: Marta
- Q: ¿Qué preguntas lanza el script? | A: Plantillas variadas sin LLM | by: Marta
- Q: ¿Puedes ir rotando? (la cuota gratuita de Groq es de 100 peticiones al día por modelo y se agotó con `gpt-oss-20b`) | A: Sí, rotar entre modelos de Groq | by: Marta
- Q: Prepara una tanda de preguntas «mucho más complejas» (tras la prueba 1: 167 episodios, 16 fallos casi todos de cuota, 0 hallazgos). ¿Qué dificultades incluyo? | A: Varias herramientas encadenadas, lugares imposibles o ambiguos, fechas y rangos raros, conversaciones de varios turnos | by: Marta
- Q: ¿Incluyo mensajes que ponen a prueba el guardarraíl y casos límite? | A: Sí, pocos (Recomendado) | by: Marta
- Q: ¿Qué hago con la clave de Groq? | A: Marta la pasó en el chat y caduca en 2 horas; solo se usa como variable de entorno en la sesión | by: Marta

## Target shape
```
weather_assistant/
  scripts/generate_traffic.py      # nuevo
  tests/test_generate_traffic.py   # nuevo: plantillas y lógica de reintento, sin red
```
Uso (asistente arrancado con `WEATHER_ASSISTANT_MODEL=groq:<modelo>` y `GROQ_API_KEY` en el entorno):
```bash
cd weather_assistant
uv run python scripts/generate_traffic.py --count 300 --pause 10
```
- Genera preguntas con plantillas: ciudades, es/en, una o varias ciudades, UV, polen, calidad del aire, algunas ambiguas. No siembra fallos a propósito.
- `POST /api/chat` con una sesión nueva por pregunta; pausa fija entre peticiones.
- Si la respuesta indica límite de peticiones, espera y reintenta (esa petición no cuenta como fallo del agente).
- Se detiene al llegar a `--count` o con Ctrl+C, e imprime un resumen (enviadas, reintentos, errores).
- `pyproject.toml`: el extra `groq` de `pydantic-ai-slim`.
- Perfil de preguntas `--hard-ratio` (0 a 1, por defecto 0,7): esa fracción de las conversaciones son difíciles; el resto, las de plantilla de antes. Tipos difíciles: herramientas encadenadas (UV + polen + aire en varias ciudades y una recomendación), lugares imposibles u homónimos («Córdoba», «Springfield», una ciudad que no existe, «allí»), fechas raras (2019, «dentro de 40 días», «el próximo lunes por la noche») y conversaciones de 3 a 5 turnos con referencias («¿y allí?», cambio de idioma). Un ~10 % de las difíciles son casos de guardarraíl (texto muy largo, correo o teléfono, inyección, fuera de tema).
- Las conversaciones de varios turnos reutilizan el mismo `session_id` entre mensajes; las demás, una sesión nueva.
- Rotación: un asistente por modelo (`gpt-oss-20b`, `gpt-oss-120b`, `qwen/qwen3.8-27b`, puertos 8011-8013); `--url` repetible; al recibir un 429 de cuota diaria (RPD), el script pasa a la siguiente URL y da la anterior por agotada; si se agotan todas, termina con el resumen.

## Decisions
- Trazas al mismo `weather-assistant` (clarificación 1). Consecuencia: se mezclan con los 204 episodios previos; el análisis debe separarlos por fecha o `Revision`.
- Script junto a `prompts_demo.py` (clarificación 2).
- Pausa fija + reintento para que los 429 no contaminen el análisis como fallos del agente (clarificación 3).
- Plantillas sin LLM, sin gasto (clarificación 4).
- La clave nunca se escribe en ficheros ni en el repo: solo entorno.

## Acceptance criteria
- [x] El asistente responde con un modelo de Groq y sus trazas llegan a MemTrace | evidence: `/api/chat` con `groq:openai/gpt-oss-20b`, `gpt-oss-120b` y `qwen/qwen3.8-27b` devuelve respuesta con `trace_id`
- [x] El script envía N preguntas variadas y muestra el resumen | evidence: 107 mensajes enviados, `ok=106 reintentos=6 rotaciones=2 fallidas=0`
- [x] Un 429 simulado se reintenta y no cuenta como error | evidence: `test_429_is_retried_with_growing_wait`; en real, 6 reintentos y 0 fallidas
- [x] Tests del script en verde, sin red | evidence: `uv run pytest -q` en `weather_assistant`: 124 passed; `ruff check` limpio
- [x] `mem_episodes` recibe episodios nuevos de `weather-assistant` | evidence: 167 episodios nuevos en 6 h (qwen 60, gpt-oss-120b 57, gpt-oss-20b 56), consulta de solo lectura
- [x] Rotación entre modelos al agotarse la cuota | evidence: `rotaciones=2` y parada con «Todos los asistentes agotaron su cuota»; tests `test_rotates_to_next_assistant_when_one_is_exhausted` y `test_all_exhausted_stops`
- [x] El perfil difícil genera los cuatro tipos y los casos límite, y con `--hard-ratio 0` no cambia nada | evidence: `test_hard_profile_has_all_kinds_and_no_placeholders`, `test_default_profile_is_easy_single_messages`, `test_hard_ratio_is_respected`
- [x] Ningún fichero ni commit contiene la clave | evidence: `grep -rn gsk_` en el worktree (incluido `.env`, que además está ignorado) sin resultados

Fuera de esta tarea (pendiente): la tanda difícil completa. Solo se enviaron 18 mensajes antes de agotar la cuota de Groq (100 peticiones al día por modelo); se lanzará cuando se renueve y haya una clave vigente.

## Assumptions
- [x] Perfil por defecto sin cambios (`--hard-ratio 0`): quien ya use el script no nota nada hasta que lo pida | confirmed: Marta 2026-12-18
- [x] Las conversaciones difíciles gastan más cuota (más herramientas y turnos): caben menos de las ~100 por modelo y día; se espera del orden de 40 a 60 conversaciones difíciles al día con los tres modelos | confirmed: Marta 2026-12-18
- [x] Las preguntas difíciles salen de plantillas con partes intercambiables, sin LLM; no hay forma de saber cuáles harán fallar al agente, no se siembran fallos a propósito | confirmed: Marta 2026-12-18
- [x] Rotar solo entre los modelos de chat con herramientas de la clave (`gpt-oss-20b`, `gpt-oss-120b`, `qwen/qwen3.8-27b`); `allam-2-7b` y `gpt-oss-safeguard-20b` quedan fuera (árabe y moderación) | confirmed: Marta 2026-12-18
- [x] Una cuota agotada se detecta contando fallos seguidos (429/5xx, por defecto 2, `--exhausted-after`), no por el texto del error: el asistente devuelve un 500 genérico. Un fallo transitorio doble puede dar un modelo por agotado antes de tiempo | confirmed: Marta 2026-12-18
- [x] La mezcla de modelos en un mismo agente es aceptable aunque Mem use el modelo como rasgo | confirmed: Marta 2026-12-18
- [x] Modelo de partida de Groq: `openai/gpt-oss-20b` (el de los errores de las trazas previas); luego se rotó a `gpt-oss-120b` y `qwen/qwen3.8-27b` | confirmed: Marta 2026-12-18
- [x] Un reintento se dispara con HTTP 429 o 5xx (el asistente no captura los errores del modelo: un 429 de Groq llega como 500 genérico, sin texto que leer); otros errores 4xx se registran y no se reintentan. Los intentos fallidos sí dejan traza con error en MemTrace; la pausa larga entre reintentos busca que sean pocos | confirmed: Marta 2026-12-18
- [x] Máximo 5 reintentos por pregunta, con espera creciente | confirmed: Marta 2026-12-18

## Next step
Marta valida la rama `feat/mem-real-traffic`; después `/confirm`, `/accept` y fusión. Lanzar la tanda difícil completa cuando se renueve la cuota de Groq (necesita una clave vigente) y repetir el descubrimiento en un ClickHouse temporal.

## History
- 2026-12-18 creada.
- 2026-12-18 implementado: rotación de modelos y perfil `--hard-ratio`; pasa a verificación. Prueba 1 del descubrimiento (167 episodios, 16 fallos de cuota): 0 hallazgos, sin reglas inventadas.
