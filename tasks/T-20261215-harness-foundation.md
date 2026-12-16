---
id: T-20261215-harness-foundation
status: done
phase: Observability for harnesses (1 of 4)
review: human
files:
  - migrations/clickhouse/024_harness.sql
  - kustomization.yaml
  - deploy/helm/memtrace/migrations/clickhouse/024_harness.sql
  - api/src/
  - api/tests/
  - dashboard/src/ui/pages/ConversationsPage.vue
  - dashboard/src/
  - docs-site/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 2022090b83e3
sessions: 2ff603cd-5158-4320-a36f-c5fb52aae193
accepted_by: Marta
accepted_on: 2026-12-16
---
# Harness data foundation and the Harness column in Conversations

## Request
"me gusta, lo implementas en memtrace?" — about the proposal "MemTrace · Vista de harnesses" (a Claude Design
artifact). It adds, for any harness (Claude Code, Pi, OpenCode, Weldon), a fixed core plus a dynamic part, and shows
sandboxes and saved views. This is task 1 of 4. Later tasks: 2) Harness view in the conversation detail, 3) Sandboxes
screen, 4) generic saved views.

## Clarifications
- Q: Split into 4 tasks, only task 1, or everything in one branch? | A: 4 tareas en orden | by: Marta
- Q: Read the harness fields from ClickHouse with computed columns for the fixed ones, or only from the attribute map? | A: Columnas calculadas para lo fijo | by: Marta
- Q: Weldon does not report sandbox creation, stop, delete or `container.id` yet. First Weldon, or derive from commands? | A: Primero Weldon, luego esa pantalla (that is task 3; it does not block this one) | by: Marta
- Q: How does MemTrace know a conversation belongs to a harness and which one? | A: service.name + señal | by: Marta
- Q: The `Revision` column reads the deprecated `vcs.repository.ref.revision`; Weldon now sends `vcs.ref.head.revision`. | A: not asked, recorded as assumption 1 | by: Claude

## Target shape
Data check done before writing this: ingest keeps every span attribute in `SpanAttributes` (a full `Map`), and the API
already groups/filters by any key (ADR-030), so no ingest change is needed.

Migration `024_harness.sql` (same file in Helm, listed in `kustomization.yaml`):
```sql
-- Revision accepts the current OTel name and the deprecated one the SDKs still send
ALTER TABLE memtrace.otel_traces MODIFY COLUMN Revision LowCardinality(String) MATERIALIZED
  if(ResourceAttributes['vcs.ref.head.revision'] != '', ResourceAttributes['vcs.ref.head.revision'],
     ResourceAttributes['vcs.repository.ref.revision']);
-- Harness = service.name of the spans that carry a harness signal ('' otherwise)
ADD COLUMN Harness LowCardinality(String) MATERIALIZED
  if(arrayExists(k -> startsWith(k, 'weldon.'), mapKeys(SpanAttributes)), ServiceName, '')
ADD INDEX idx_harness Harness TYPE bloom_filter(0.01)
-- MATERIALIZE COLUMN / INDEX for rows already stored (as 011 and 016 do)
```

API: `GET /conversations` accepts `harness=<name>`; each item gets `harness: string | null`, `permissionsDenied`
and `sandboxCount` (spans with `weldon.approval.decision = rejected` or `weldon.sandbox.denied = true`, and distinct `container.id`; 0 when absent).
Dashboard, Conversations page (martia components only): a **Harness** column ("–" when none), a **Harness** filter
next to the existing ones, and the two counts. No new page.

## Decisions
- Fixed fields as MATERIALIZED columns, dynamic ones stay in the map — clarification 2.
- Detection by `service.name` plus a signal — clarification 4. The signal is, for now, any `weldon.*` attribute;
  other harnesses join through a Collector converter in a later task (assumption 2).
- Revision fix goes in this task because without it the code version of every Weldon trace is lost (assumption 1).

## Acceptance criteria
- [x] After the migration, spans with `vcs.ref.head.revision` and spans with `vcs.repository.ref.revision` both fill `Revision`; the revision filter finds both. | evidence: ClickHouse desechable (podman), migraciones 001-024 sin error; spans con `vcs.ref.head.revision` y con `vcs.repository.ref.revision` rellenan `Revision` (new123, old456); el filtro lo cubre `dashboard/tests/ui/revision-filter.test.ts` (verde)
- [x] A conversation with `weldon.*` spans lists `weldon` under Harness; one without shows "–". | evidence: en ClickHouse real `Harness` = weldon / Claude-Code / otro para spans con señal y vacío para el resto; columna y "–" en `ConversationsPage.vue`, tests de dashboard 1076 verdes (no se probó en el navegador)
- [x] The Harness filter returns only that harness's conversations; with no filter nothing changes for existing conversations. | evidence: `api/tests/http/handlers.test.ts` y `conversations-service.test.ts` (api: 1410 tests verdes); no hay test de integración del filtro
- [x] `api`: `npm run typecheck`, `npm test`; `dashboard`: `npm run typecheck`, `npm test`, `npm run build`; `python3 scripts/check-helm-parity.py` where `helm` exists. | evidence: api typecheck y 1410 tests OK; dashboard typecheck, 1076 tests y build OK; `check-helm-parity.py` NO se pudo ejecutar (no hay `helm` instalado); integración: 3 fallos (overview-totals x2, prompt-evidence x1) que fallan igual en main
- [x] `docs-site` mentions the Harness filter and the attributes MemTrace reads. | evidence: `docs-site/platform/dashboard.md` (+8 líneas)

## Assumptions
- [x] 1. `Revision` accepts both OTel names (old and current). The SDKs of MemTrace keep sending the old one until their own task changes it. | confirmed: Marta 2026-12-16
- [x] 2. "Harness signal" = `service.name` in a known list (claude-code, opencode, pi, codex, codex_cli_rs, weldon) or any `weldon.*` attribute (changed on 2026-12-16 after Marta asked about Pi and Claude Code; she chose "Lista de nombres + weldon.*"). The service names of the harnesses other than Weldon are from memory and were NOT checked against what each one really sends. | confirmed: Marta 2026-12-16
- [x] 3. `sandboxCount` counts distinct `container.id` only; sandboxes that never ran a command appear in task 3, once Weldon reports them. | confirmed: Marta 2026-12-16
- [x] 4. `permissionsDenied` uses the values Weldon really emits (`rejected`, `sandbox.denied`), not `denied` as first written. `sandboxCount` stays 0 until Weldon sends `container.id` on commands (before task 3). | confirmed: Marta 2026-12-16
- [x] 5. The Harness dropdown lists the harnesses seen in the conversations already loaded, not a separate endpoint; it is hidden when none has a harness. | confirmed: Marta 2026-12-16
- [x] 6. No ADR: new column and filter follow ADR-065 and ADR-030. The convention goes in `docs/ui-conventions.md` only if the column adds a new pattern. | confirmed: Marta 2026-12-16

## Next step
Verified. Person runs `/accept`, then merge `feat/harness-foundation` to main.

## History
- 2026-12-15 approved by Marta in the chat ("Apruebo!") because `/approve` does not exist in the Weldon session where this was worked; the hook fingerprint is NOT registered: run `/approve` from a session inside MemTrace.
- 2026-12-15 built: migration 024 (+ Helm copy, kustomization), API (filter, 3 fields), dashboard (column, filter, es/en), tests, docs-site.
- 2026-12-16 detection widened to a list of known harness names in migration 024.
- 2026-12-16 verified (typecheck, tests, build, migrations on a throwaway ClickHouse); assumptions confirmed by Marta.
- 2026-12-15 created in worktree `.worktrees/harness-foundation`, branch `feat/harness-foundation`.
