---
id: T-20261219-atif-otel-gap
status: done
phase: Research (trajectory observability), documentation
review: human
files:
  - docs/research/atif-otel-gap-analysis.md
approved_by: Marta
approved_on: 2026-12-19
fingerprint: 1de1f8638e3f
sessions: 50d178ad-e206-420c-951d-379323ab3c29
accepted_by: Marta
accepted_on: 2026-12-19
---
# ATIF v2.0 → OpenTelemetry gap analysis (Phase 1 of the research proposal)

## Request
"Fase 1: matriz ATIF → OTel", from the research proposal `agent_trajectory_observability_opentelemetry.md`
(not in the repo). Compare each ATIF v2.0 field with what OpenTelemetry offers and with what MemTrace already stores.
Explicit logical step order is in scope ("lo del orden creo que sí que es importante"). Forks, rewinds and context
compaction are out ("no quiero cubrirlo todavía"). No code.

## Clarifications
- Q: Where and in which language does the matrix go? | A: docs/research/atif-otel-gap-analysis.md, en español | by: Marta
- Q: If the full ATIF v2.0 schema cannot be read from the public sources (Google blog, Harbor repo), what do I do? | A: Paro y te pido el esquema | by: Marta
- Q: What else should come out besides the matrix? | A: Solo la matriz y la lista de huecos (sin tocar roadmap ni backlog) | by: Marta
- Q: How will you validate it? | A: Leo el documento en la rama y doy el ok | by: Marta

## Target shape
One file, `docs/research/atif-otel-gap-analysis.md`, in Spanish (OTel and ATIF terms stay in English):

```
1. Fuentes consultadas (URL y fecha)
2. Matriz: una fila por elemento de ATIF
   | Elemento ATIF | Significado | Primitiva OTel | Convención OTel existente | Lo que MemTrace guarda hoy | Estado | Pérdidas / hueco |
   Estado: nativo · convención existente · convención nueva · almacenamiento externo · con pérdida
3. Orden lógico de los pasos: cómo se infiere hoy (Timestamp + jerarquía de spans) y qué propone ATIF
4. Lista de huecos, priorizada
5. Fuera de alcance: forks, rewinds, compactación de contexto
```

## Decisions
- Spanish, in `docs/research/` next to `mem-graph-spike.md` (clarification 1).
- ATIF content is only taken from the real schema; if it is not readable I stop and ask (clarification 2).
- No changes to `roadmap.md` or `backlog.md`; the gaps live only in this document (clarification 3).
- No ADR: it is research, not an irreversible decision.
- `review: human` because Marta validates the document before the merge (clarification 4).

## Acceptance criteria
- [x] Every element of the ATIF v2.0 schema (except forks, rewinds, compaction) has a row | evidence: 28 rows grouped by object in section 3; the 28 canonical action types are one row, and the event-stream records (`event`, `extension`) are only described in section 2, not as rows
- [x] The "MemTrace hoy" column matches the code | evidence: each claim names the attribute, column or file; checked `semconv.py`, migrations 001/002/016/022/024/025, `redaction.py`, `settings.py` (16384) and `clickhouse-trace-repository.ts` (`ORDER BY Timestamp ASC`)
- [x] The logical step order has its own section | evidence: section 4
- [~] Sources with URL and date; nothing in the matrix is invented | evidence: section 1 lists URLs and date and what was NOT read (⚠ rows); the OTel `gen_ai.*` status was not checked against the OTel spec, said in section 1
- [x] `python3 scripts/check-md-links.py` passes | evidence: "OK: 274 Markdown files, no broken relative links"

## Assumptions
- [x] The matrix covers ATIF v2.0 only, not earlier versions | confirmed: Marta 2026-12-19
- [x] I read MemTrace's current state from the SDK (`sdk/python`) and the ClickHouse migrations; I did not read the Collector config, Helm or the TypeScript SDK | confirmed: Marta 2026-12-19
- [x] The ATIF fields come from the spec and JSON Schema read through a subagent; the canonical-actions JSON Schema, `atif.proto` and some consolidation rules (R9 header, action invariants 4+) were not read | confirmed: Marta 2026-12-19
- [x] The state "C" (existing convention) rests on the `gen_ai.*` names MemTrace already uses, not on the OTel spec | confirmed: Marta 2026-12-19

## Next step
Marta reads `docs/research/atif-otel-gap-analysis.md` on branch `docs/atif-otel-gap`, then `/confirm` and `/accept`, then merge to main.

## History
- 2026-12-19: definition written after four clarifications.
- 2026-12-19: ATIF sources read, matrix written, moved to verification.
