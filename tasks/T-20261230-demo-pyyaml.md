---
id: T-20261230-demo-pyyaml
status: done
phase: Operación en producción (F8, ADR-096)
review: human
files:
  - Makefile
  - deploy/compose/sync.py
  - deploy/compose/README.md
approved_by: Marta
approved_on: 2026-12-30
fingerprint: 1d4cba0541a0
sessions: 4f8ea7ac-3f64-4f43-a4f2-19dca18bbabc
accepted_by: Marta
accepted_on: 2026-12-30
---
# `make demo` sin necesidad de PyYAML

## Request
`make demo` falla en una máquina cuyo Python no tenga PyYAML, porque ejecuta `deploy/compose/sync.py`.

## Clarifications
- Q: Propuesta: que `make demo` no ejecute `sync.py` (los archivos generados están en el repo y CI comprueba que están al día). ¿Lo arreglo? | A: ok | by: Marta

## Target shape
    make demo     # solo necesita Docker con Compose: usa deploy/compose/generated tal como está en el repo
    python3 deploy/compose/sync.py   # lo ejecuta quien cambie k8s/ (si no, falla el workflow "Compose demo")

## Decisions
- Se quita la línea del target `demo` y se actualizan el docstring de `sync.py` y el README de Compose.

## Acceptance criteria
- [x] Con un `python3` sin PyYAML, `make demo` arranca la demo | evidence: `make -n demo` no invoca python (0 apariciones); `make demo DEMO_PORT=8090` → exit 0 y HTTP 200
- [x] `python3 deploy/compose/sync.py --check` sigue dando OK | evidence: `OK: the Compose demo matches the Kubernetes manifests`
- [x] El README de Compose y `sync.py` ya no dicen que `make demo` regenera los archivos | evidence: diff de las dos líneas

## Assumptions
- none

## Next step
Marta: `/accept`; después fusionar a main (llevando antes este archivo actualizado).

## History
