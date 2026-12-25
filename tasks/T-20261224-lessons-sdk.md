---
id: T-20261224-lessons-sdk
status: done
phase: Fase 2 (Mem, 2.3)
review: human
files:
  - api/src/
  - api/tests/
  - sdk/python/
  - sdk/typescript/
  - sdk/conformance/
  - dashboard/src/
  - dashboard/tests/
  - docs/
  - docs-site/
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 9861251c6a80
sessions: 3d5fc439-4937-4d0c-9a54-c1a0015468b3
accepted_by: Marta
accepted_on: 2026-12-25
---
# Las reglas aprobadas llegan al agente (`lessons.get`)

## Request
«Sii» a avanzar con `{{lessons}}` en el SDK.

## Clarifications
- Q: ¿Qué reglas se envían al agente? | A: Activas del entorno, con un máximo; se filtran si el código indica herramientas o intención | by: Marta
- Q: ¿En qué SDK? | A: Python y TypeScript | by: Marta
- Q: La API rechaza la clave del agente en `mem.findings()` y `mem.save()`, ¿se arregla aquí? | A: Sí, aquí | by: Marta
- Q: ¿Cómo se usan las reglas en el código? | A: Pedirlas a mano | by: Marta

## Target shape
```python
from memtrace import lessons, prompts

rules = lessons.get(tools=["get_forecast"])   # todos los filtros son opcionales
system = prompt.compile(city=city, lessons=rules.text)
```
```ts
const rules = await lessons.get({ tools: ["get_forecast"] });
const system = prompt.compile({ city, lessons: rules.text });
```
`rules.text` es una lista `- <regla>` por línea, o vacío si no hay. `rules.items` trae id, versión y texto.

API, con la clave del agente (`Authorization: Bearer`) o con sesión:
- `GET /experiments/{id}/lessons/active?environment=dev` (nuevo)
- `GET /experiments/{id}/mem/patterns` y `POST /experiments/{id}/lessons` pasan a aceptar la clave
- Aprobar, activar, editar y el resto siguen exigiendo una persona

## Decisions
- El entorno es el de `MEMTRACE_ENVIRONMENT`, como en los prompts; se puede pasar `environment=`.
- La traza guarda qué reglas se usaron (`memtrace.lessons` = `id@versión`), para medir su efecto después.
- ADR-104 se amplía (contrato del SDK y acceso con clave); no se crea un ADR nuevo.
- Se quita el aviso de Learning de que las reglas aún no llegan al agente, sustituido por cómo usarlas.

## Acceptance criteria
- [x] Una regla activada en `dev` llega con `lessons.get` en Python y en TypeScript; apagada, deja de llegar | evidence: 2026-12-25 en local, SDK Python y TypeScript reciben la regla activada; apagada, Python devuelve vacío
- [x] Con la clave de un agente no se leen reglas ni hallazgos de otro, ni se puede aprobar o activar | evidence: `lesson-key-routes.test.ts` (403 en otro agente, 401 al aprobar y activar) y aislamiento en `lessons.test.ts` contra un Postgres temporal (7 pasan)
- [x] `mem.findings()` y `mem.save()` funcionan contra la API real con la clave | evidence: 2026-12-25 contra la API local: `save` devuelve `proposed` en los dos SDK (finding_id inventado) y `findings` responde con 0
- [x] Si MemTrace no responde, `lessons.get` devuelve vacío y el agente sigue | evidence: `test_lessons.py` y `lessons.test.ts` en verde
- [x] La traza muestra las reglas usadas | evidence: ClickHouse: `memtrace.lessons` = `a5aadc97-…@1` en las trazas de Python y TypeScript
- [x] Tests, tipos y lint de `api/`, `dashboard/` y los dos SDK en verde | evidence: api 1592 pasan, dashboard 1244, Python 486, TypeScript 157; tipos y lint sin errores

## Assumptions
- [x] Como mucho 10 reglas y 2.000 caracteres; primero las activadas más recientemente | confirmed: Marta 2026-12-25
- [x] El SDK guarda la respuesta 60 segundos; si falla usa la última conocida | confirmed: Marta 2026-12-25
- [x] Sin filtros llegan todas las activas; con filtros, las que coinciden en alguno de ellos | confirmed: Marta 2026-12-25
- [x] El SDK de TypeScript ya tenía `mem.findings` y `mem.save`; el arreglo de la clave les sirve igual, sin cambiarlos | confirmed: Marta 2026-12-25
- [x] El aviso de Learning cambia a «el agente recibe las reglas activas llamando a `lessons.get()`» | confirmed: Marta 2026-12-25

## Next step
Fusionada a main; faltan `/confirm` y `/accept` de Marta.

## History
