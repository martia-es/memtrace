---
id: T-20261223-repo-cleanup
status: done
phase: maintenance (repository structure)
review: human
files:
  - examples/
  - weather_assistant/
  - rag_assistant/
  - spikes/
  - docs/research/
  - Makefile
  - README.md
  - CONTRIBUTING.md
  - CLAUDE.md
  - .gitignore
  - .dockerignore
  - .github/workflows/
  - docs/
  - docs-site/
  - dashboard/README.md
  - dashboard/src/ui/
  - analytics/mem/
  - sdk/python/memtrace/application/security/detectors.py
  - api/src/worker/
  - k8s/85-backfill-experiment-id.yaml
  - k8s/88-dedupe-otel-traces.yaml
  - deploy/helm/memtrace/templates/88-dedupe-otel-traces.yaml
  - deploy/compose/seed.sql
  - pyproject.toml
  - tasks/T-20261218-aa-paper-template.md
approved_by: Marta
approved_on: 2026-12-23
fingerprint: 4bce49c87a8d
sessions: 3a75c0b8-1734-4e12-aca6-971227ccfe38
accepted_by: Marta
accepted_on: 2026-12-23
---
# Repository cleanup: examples folder, shorter Makefile, research in its own repository

## Request
"Creo que este repo tiene demasiadas cosas, me gustaria sacar algunas a otro repo si fuese posible, o
estructurarlo diferente." Then: "Hazlo y limpia el Makefile con los comandos necesarios. Y el resto" and
"Sacalo!" (spikes and research).

## Clarifications
- Q: How to create the new repository for spikes/ and docs/research/? | A: Privado con historial (martia-es/memtrace-research) | by: Marta
- Q: What to do with the paper (branch docs/aa-paper-template, not merged)? | A: Llevarlo al repo nuevo | by: Marta
- Q: Remove diagrams, npm-publish, tunel, backfill-experiment-id, dedupe, dedupe-cleanup and merge the weather/rag targets into assistants and assistants-stop? | A: Sí, todo | by: Marta
- Q: How to order examples/? | A: Agentes y scripts | by: Marta
- Q: Which parts of the product move out? | A: "4. ok" to keeping sdk, api, dashboard, analytics, migrations and deployment here | by: Marta

## Target shape
```
examples/
  README.md
  scripts/            01_*.py … 08_*.py, data/
  weather_assistant/
  rag_assistant/
make assistants        # starts (or restarts) both, ports 8000 and 8001; used by make up
make assistants-stop   # also run by make down
```
martia-es/memtrace-research (private): spikes/, research/ (including the paper from docs/aa-paper-template).
MemTrace no longer has spikes/ or docs/research/.

## Decisions
- Folder names of the agents do not change; only their parent.
- Links to the moved material become plain text naming the private repository.
- Docs that mention a removed make target give the underlying command instead.

## Acceptance criteria
- [x] Both agents pass `uv run pytest -q` from their new folder and their Docker images build | evidence: 131 and 125 tests passed; both images built and imported app.main
- [x] `make -n up`, `make -n down`, `make -n dev-data` and `make assistants` work; `make help` has no removed target | evidence: make -n of up, down, dev-data, assistants, assistants-stop ok; make assistants not run for real (see test plan)
- [x] `python3 scripts/check-md-links.py` and `python3 scripts/check-helm-parity.py` pass | evidence: 278 Markdown files OK; chart matches Kustomize
- [x] No tracked file points to an old path | evidence: git grep: only mentions naming memtrace-research remain
- [x] memtrace-research exists, is private, and holds the files with their history and the paper | evidence: gh repo view: PRIVATE; 47+ commits pushed, research/mem-paper/aa/paper.pdf included

## Assumptions
- [x] MemTrace's git history is not rewritten: the old files remain visible in past commits | confirmed: Marta 2026-12-23
- [x] The paper task is closed here as moved, without merging its branch into main | confirmed: Marta 2026-12-23
- [x] Untracked files (docs/arquitectura-*, load-testing/lectura-escalable.md, .DS_Store) are left untouched | confirmed: Marta 2026-12-23
- [x] Ignored local files of the agents and spikes (.env, data, results) are moved along, not deleted | confirmed: Marta 2026-12-23
- [x] Also removed tracked generated files: analytics/mem egg-info and docs/.DS_Store (analytics/model_pricing egg-info is left: not in files) | confirmed: Marta 2026-12-23
- [x] examples/ is no longer excluded from the Docker context, only examples/scripts | confirmed: Marta 2026-12-23
- [x] make assistants only runs in the background; the foreground weather/rag modes are gone | confirmed: Marta 2026-12-23

## Next step
Marta validates; then /confirm, /accept and merge. After merging: move the ignored local files of the main checkout (agents' .env and data to examples/, spikes data to ~/Proyectos/memtrace-research) and remove .worktrees/aa-paper-template (task T-20261218-aa-paper-template moved to memtrace-research; its branch is not merged).

## History
