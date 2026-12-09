---
id: T-20261208-claude-md
status: done
files:
  - CLAUDE.md
  - README.md
approved_by: Marta
approved_on: 2026-12-08
fingerprint: 4125000ded31
accepted_by: Marta
accepted_on: 2026-12-08
---
# Complete CLAUDE.md and document the task skill in the README

## Request
"create a CLAUDE.md for this project"
"I want the README to say that the task skill must always be used, and to describe how to use it"

## Decisions
- A CLAUDE.md with working rules already exists: they are kept as they are and completed, not replaced.
- Only what is useful for an assistant is added: what the project is, structure, architecture and commands (start, tests, lint).
- Short and without duplicating README or docs/: they are linked.
- The README gets a short section about the task skill (the README must stay clean).
- docs-site/ is not touched: this is an internal process, it does not affect library users.

## Acceptance criteria
- [x] The existing CLAUDE.md rules stay intact (the diff only adds lines) | evidence: `git diff --numstat` → CLAUDE.md 33 added, 0 deleted
- [x] CLAUDE.md includes the project's description, structure and basic architecture | evidence: `grep` in CLAUDE.md → "El proyecto" (line 20), flow (35) and architecture rules (37)
- [x] The commands and paths mentioned exist in the repo | evidence: loop with `test -e` and `grep` on the Makefile with no "FALTA"; npm scripts read from each package.json and Python SDK commands checked against sdk-python-ci.yml
- [x] The README says the task skill must always be used before modifying files | evidence: `grep` in README.md → lines 251 and 253
- [x] The README explains the steps and the /approve, /accept and /reject commands | evidence: `grep` in README.md → lines 256 and 258; `check-md-links.py` → OK, 135 files

## History
