---
id: T-20261208-claude-md
estado: hecha
archivos:
  - CLAUDE.md
  - README.md
aprobado_por: Marta
aprobado_el: 2026-12-08
huella: 4125000ded31
aceptado_por: Marta
aceptado_el: 2026-12-08
---
# Completar el CLAUDE.md y documentar la skill task en el README

## Petición
"crea un CLAUDE.md para este proyecto"
"Quiero que el README describa que siempre hay que usar la skill de task y describir cómo usarse"

## Decisiones
- Ya existe un CLAUDE.md con reglas de trabajo: se conservan tal cual y se completa, no se reemplaza.
- Se añade solo lo útil para un asistente: qué es el proyecto, estructura, arquitectura y comandos (arrancar, tests, lint).
- Breve y sin duplicar README ni docs/: se enlazan.
- El README tendrá una sección corta sobre la skill task (el README debe seguir limpio).
- docs-site/ no se toca: es un proceso interno, no afecta a quien usa la librería.

## Criterios de aceptación
- [x] Las reglas actuales de CLAUDE.md siguen intactas (el diff solo añade líneas) | evidencia: `git diff --numstat` → CLAUDE.md 33 añadidas, 0 borradas
- [x] CLAUDE.md incluye descripción, estructura y arquitectura básica del proyecto | evidencia: `grep` en CLAUDE.md → "El proyecto" (línea 20), flujo (35) y reglas de arquitectura (37)
- [x] Los comandos y rutas citados existen en el repo | evidencia: bucle con `test -e` y `grep` en Makefile sin ningún "FALTA"; scripts npm leídos de cada package.json y comandos del SDK Python contrastados con sdk-python-ci.yml
- [x] El README dice que hay que usar siempre la skill task antes de modificar archivos | evidencia: `grep` en README.md → líneas 251 y 253
- [x] El README explica los pasos y los comandos /approve, /accept y /reject | evidencia: `grep` en README.md → líneas 256 y 258; `check-md-links.py` → OK, 135 archivos

## Historial
