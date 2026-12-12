---
id: T-20261212-readme-pypi
status: done
phase: Docs
files:
  - README.md
approved_by: Marta
approved_on: 2026-12-12
fingerprint: 07ec5592c3f8
sessions: 8f39ca86-ea35-4f53-bbd0-8570c8461091
accepted_by: Marta
accepted_on: 2026-12-12
---
# README: the Python SDK is published on PyPI

## Request
"El readme dice que memtrace no esta publicada pero si que esta la libreria!!"

## Clarifications
- none: one-line factual fix in README.md; the person states the package is already published, the rest of the docs (docs-site) already tell users to `pip install memtrace-ai`.

## Target shape
README.md line 180, before:
`# SDK Python (paquete memtrace-ai, aún no publicado en PyPI; import memtrace): ...`
after:
`# SDK Python (paquete memtrace-ai en PyPI; import memtrace): ...`

## Decisions
- Only remove the false "not published" claim; line 114 (`pip install -e sdk/python`) stays, it is the dev install.

## Acceptance criteria
- [x] README.md no longer says the package is unpublished | evidence: grep "aún no publicado" README.md returns nothing

## Assumptions
- none

## Next step
Person validates and merges to main.

## History
