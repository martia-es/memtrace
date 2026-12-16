---
id: T-20261216-public-readme
status: done
phase: Adopción (primera impresión del repo)
review: human
files:
  - README.md
  - load-testing/load_gate.py
  - .github/workflows/load-gate.yml
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 5aec3e53463c
sessions: 019a98bc-3cdb-4d27-905b-c6356aad09b8
accepted_by: Marta
accepted_on: 2026-12-16
---
# English README, repo description and a working load gate

## Request
"Soluciona la descripcion (todo en ingles), el README: en ingles y el load gate tambien. Luego vemos el tema de kubernetes."

## Clarifications
- Q: Repo description text | A: "Open-source observability and learning platform for AI agents: OpenTelemetry traces, evaluations and memory, running locally on Kubernetes." (Observability + learning) | by: Marta
- Q: How far to translate the README | A: Whole README.md (text, mermaid labels, tables); docs/ and docs-site/ stay as they are | by: Marta
- Q: How to fix the load gate | A: Fix the import and run the workflow by hand (workflow_dispatch) on the branch to prove it passes | by: Marta
- Q: Language of the load gate | A: Yes, translate comments, printed messages and report of load_gate.py and the workflow comment to English | by: Marta

## Target shape
- GitHub repo description set with `gh repo edit --description`.
- `README.md` fully in English, same structure, links and ADR references.
- `load_gate.py`: `from memtrace.adapters.outbound.otel.exporters import exporter_factory as factory` (the old `otel.factory` no longer exists, which is why the nightly runs fail since 2026-12-12); comments and messages in English.
- `load-gate.yml`: header comment in English; steps unchanged.

## Decisions
- Import fix instead of re-exporting from the SDK: the script is the only user and the SDK public surface should not grow for a test hook.

## Acceptance criteria
- [x] Repo description visible on GitHub | evidence: `gh repo view --json description` returns the English text
- [x] README.md has no Spanish left and `python3 scripts/check-md-links.py` passes | evidence: "OK: 199 Markdown files, no broken relative links"
- [x] `load_gate.py` imports cleanly with the SDK installed and has no Spanish left | evidence: `py_compile` ok, `exporter_factory.build_otlp_exporter` imports, grep for accents/FALLO empty
- [x] Load gate workflow run on the branch finishes green | evidence: run 49813005516 on fix/public-readme, "Run the gate" passed

## Assumptions
- [x] Other docs that quote load gate output in Spanish (load-testing/README.md, docs-site/platform/operations.md) are left for another task | confirmed: Marta 2026-12-16

## Next step
Built. Person validates, `/confirm`, `/accept` and merge.

## History
