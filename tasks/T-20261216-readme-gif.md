---
id: T-20261216-readme-gif
status: done
phase: Adopción (primera impresión del repo)
review: human
files:
  - README.md
  - docs/images/demo.gif
  - docs/images/dashboard-overview.png
approved_by: Marta
approved_on: 2026-12-16
fingerprint: ec22c7ab93a3
sessions: 75c7f228-e000-409b-a825-ff11ebc6fbb8
accepted_by: Marta
accepted_on: 2026-12-16
---
# GIF de demo del dashboard en el README

## Request
"GIF o vídeo corto de 60 segundos en el README, en vez de solo la captura." La persona respondió "si" a que yo grabe el GIF con el navegador.

## Clarifications
- Q: ¿El GIF sustituye la captura o va debajo? | A: GIF sustituye la captura (Recomendado) | by: Marta
- Q: ¿Qué hacemos con el vídeo de 60 s (con el navegador solo se generan GIF)? | A: Solo GIF ahora (Recomendado), sin enlace a vídeo | by: Marta
- Q: ¿Qué recorrido se muestra? | A: Overview → Conversación → Traza (Recomendado) | by: Marta
- Q: ¿Quién graba el GIF? | A: "si" a la oferta de que lo grabe Claude con el navegador | by: Marta

## Target shape
README.md, línea 13, antes y después:

```md
![MemTrace dashboard overview](docs/images/dashboard-overview.png)
→
![MemTrace dashboard: overview, conversation and trace](docs/images/demo.gif)
```

- `docs/images/demo.gif` nuevo: 15-30 s, menos de 10 MB, recorrido Overview → Conversación → Traza con datos de ejemplo.
- `docs/images/dashboard-overview.png` se elimina si nada más lo referencia.
- Sin enlace a vídeo (queda fuera de esta tarea).

## Decisions
- El GIF reemplaza la captura (Clarifications 1).
- No hay vídeo ni enlace a vídeo; se hará en otra tarea si hace falta (Clarifications 2).
- Se graba con la herramienta de navegador contra el dashboard real levantado con `make up` (Clarifications 3 y 4).

## Acceptance criteria
- [x] `docs/images/demo.gif` existe, dura 15-30 s y pesa menos de 10 MB | evidence: 24,3 s, 3,6 MB, 960x540
- [x] El GIF muestra Overview, una conversación y su traza con datos | evidence: hoja de contactos de 6 fotogramas revisada: Overview, lista, vista previa con timeline, conversación completa
- [x] README.md usa el GIF en lugar de la captura y se ve bien en la vista previa de GitHub | evidence: README.md línea 13 apunta a docs/images/demo.gif; la vista previa en GitHub la confirma Marta en la rama
- [x] `python3 scripts/check-md-links.py` pasa | evidence: OK, 213 archivos, sin enlaces rotos

## Assumptions
- [x] Se añaden datos de ejemplo al entorno local solo para grabar; no se commitean | confirmed: Marta 2026-12-16
- [x] Texto alternativo del GIF en inglés, como el README actual | confirmed: Marta 2026-12-16
- [x] No hay cambios en docs-site/ (no es información para usuarios de la librería) | confirmed: Marta 2026-12-16
- [x] La extensión de Chrome no estaba conectada y el dashboard del clúster exige Google/Microsoft: se grabó con Chrome headless (playwright-core + Pillow, en carpeta temporal) contra la demo con Docker Compose de `main` (`make demo`, puertos 8090/3091), con 6 ejecuciones de `examples/02_multi_step_agent.py` como datos | confirmed: Marta 2026-12-16
- [x] La demo y el entorno temporal de grabación son locales; la demo se detiene con `make demo-down` al terminar | confirmed: Marta 2026-12-16

## Next step
Hecho. Marta valida con el plan de pruebas del mensaje de entrega, luego `/confirm`, `/accept` y fusión a main.

## History
- 2026-12-16 · definición creada tras las respuestas de Marta.
- 2026-12-16 · aprobada; grabado el GIF y sustituida la captura en el README.
