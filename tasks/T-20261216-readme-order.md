---
id: T-20261216-readme-order
status: done
phase: Adopción (primera impresión del repo)
review: human
files:
  - README.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 490a27a6586b
sessions: 019a98bc-3cdb-4d27-905b-c6356aad09b8
accepted_by: Marta
accepted_on: 2026-12-16
---
# README order: problem → screenshot → SDK snippet → quickstart → architecture

## Request
"El README abre con arquitectura y modelo de datos antes que con «qué problema resuelvo y cómo lo pruebo». Un desconocido decide en 30 segundos: problema → captura → quickstart → arquitectura. Ahora mismo tiene que bajar mucho para llegar al inicio rápido."

Added later by Marta: (1) "Falta el snippet de instalación del SDK arriba del todo. pip install memtrace-ai y tres líneas de código venden más que el diagrama de Kafka." (2) "El pilar «Mem / aprendizaje» suena ambicioso y vago… márcalo como experimental para no prometer de más." (3) "Sin badges de CI/versión/licencia… son la señal rápida de «esto está vivo»."

## Clarifications
- Q: Order of the README | A: already in the request: problem → screenshot → quickstart → architecture | by: Marta
- Q: Language | A: English, as decided in T-20261216-public-readme | by: Marta
- Q: SDK snippet at the top | A: already in the request: `pip install memtrace-ai` plus three lines of code | by: Marta
- Q: Mem pillar | A: already in the request: mark it as experimental | by: Marta
- Q: Badges | A: already in the request: CI, version and license | by: Marta

## Target shape
README sections, in this order (content is moved, not rewritten, except the new blocks):

1. Title + tagline
2. **Badges** (one line): PyPI version, npm version, MIT license, Python SDK CI, TypeScript SDK CI, Load gate. Not the Helm chart one (see Assumptions).
3. Screenshot (already there)
4. **The problem** (4–5 lines): when an agent does something odd in production you need to answer "what exactly did it do, with what data, and who approved it?" MemTrace captures the trace over OpenTelemetry, masks PII at ingestion, stores it in your own infrastructure and gives each organization and experiment its own access control. Two bullets replace "Project Pillars": **Trace** (the solid part) and **Mem** — *experimental*: it proposes lessons from traces and people approve them.
5. **Try the SDK** (right after the problem), real API taken from `sdk/python/README.md`:
   ```bash
   pip install memtrace-ai
   ```
   ```python
   from memtrace import init_tracer, trace_step

   init_tracer(service_name="my-agent")

   @trace_step(name="search", step_type="tool")
   def search(q: str) -> str: ...
   ```
   plus one line pointing to `@memtrace-ai/sdk` for TypeScript and to the SDK READMEs.
6. **Quickstart** (prerequisites, container engine, `make up`, interfaces, try it with traces, see your code changes)
7. **`Makefile` commands**
8. **Architecture** (diagram, main components, identity data model)
9. **Repository structure**
10. **Adding a user / adding an agent**
11. **Changes to the repo with the `task` skill**
12. **Additional documentation**

Same links and facts; no table of contents.

## Decisions
- "Project Pillars" is folded into the problem block, so the SDK snippet and the quickstart start within the first screen.
- Mem is labelled experimental in the README text only; docs and roadmap are not changed.
- The new problem text comes from the launch kit, without claims I cannot check (no "bank", no download numbers).
- Badges only for things that exist and are green today: PyPI `memtrace-ai` and npm `@memtrace-ai/sdk` both answer 200; the Python SDK CI, TypeScript SDK CI and Load gate runs are green.

## Acceptance criteria
- [x] Badges, screenshot, problem and SDK snippet come before the Quickstart, and the Quickstart before Architecture | evidence: headings at lines 14 (problem), 23 (SDK), 42 (Quickstart), 140 (Architecture)
- [x] Mem is marked experimental | evidence: bullet "Mem (learning), experimental" in "The problem"
- [x] The snippet uses the real SDK names (`init_tracer`, `trace_step`, package `memtrace-ai`), checked against `sdk/python/README.md` | evidence: `from memtrace import init_tracer, trace_step` imports with the SDK in the repo
- [x] Every badge renders and points to something that exists (links opened on the branch) | evidence: shields.io, PyPI and the three workflow badge.svg answer 200; npmjs.com page answers 403 to curl (bot block), registry.npmjs.org answers 200
- [x] No content is lost: every old section still exists (the diff only moves blocks plus the new ones) | evidence: the script only splits at `---` and rejoins the same 10 blocks in a new order; the Pillars block is replaced by the problem block
- [x] `python3 scripts/check-md-links.py` passes | evidence: "OK: 201 Markdown files, no broken relative links"

## Assumptions
- [x] The mermaid diagram and the data model stay unchanged | confirmed: Marta 2026-12-16
- [x] The `Helm chart` workflow has been failing (`scripts/check-helm-parity.py` exits 1 on main), so I leave its badge out; fixing the parity is a separate task, not part of this one | confirmed: Marta 2026-12-16

## Next step
Built. Person validates, `/confirm`, `/accept` and merge.

## History
