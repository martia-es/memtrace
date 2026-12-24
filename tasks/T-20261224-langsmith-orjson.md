---
id: T-20261224-langsmith-orjson
status: done
phase: Maintenance (SDK and tooling)
review: human
files:
  - uv.lock
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 9e2ac89da1d8
sessions: 478ced4e-57ed-4614-9c68-3edc4ef1c0da
accepted_by: Marta
accepted_on: 2026-12-24
---
# Actualizar langsmith para quitar orjson

## Request
«hay un problema de seguridad en el git con orjson cierto? revisalo» y, tras la propuesta, «Si».

## Clarifications
- Q: ¿Actualizo `langsmith` en `uv.lock`, en una rama aparte, para que la valides? | A: Si | by: Marta

## Target shape
```
uv lock --upgrade-package langsmith
  Update langsmith v0.14.1 -> v0.18.3
  Remove orjson v3.12.0
```

## Decisions
- Solo cambia `uv.lock`. `langsmith` 0.18.3 usa `meteorjson` (fork de Trail of Bits), que ya entra por `langgraph-sdk` (aclaración 1).
- La tarea T-20261224-deps-and-cards anota orjson en `docs/backlog.md` como pendiente; no se toca desde aquí.

## Acceptance criteria
- [x] `uv.lock` no contiene el paquete `orjson` | evidence: `grep -c '^name = "orjson"' uv.lock` → 0
- [x] `uv lock --check` pasa | evidence: «Resolved 114 packages», sin errores
- [x] Los tests de `sdk/python` pasan con el entorno del lock de la raíz | evidence: `uv run --with pytest --with pytest-asyncio pytest -q sdk/python/tests` → 394 passed, 8 skipped

## Assumptions
- none

## Next step
Marta valida la rama `chore/langsmith-update`; después, fusión a main.

## History
