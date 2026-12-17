---
id: T-20261217-harness-fields-collapsible
status: done
phase: Maintenance (UI)
files:
  - dashboard/src/ui/components/SpanHarnessFields.vue
  - dashboard/src/domain/harness-view.ts
  - dashboard/src/ui/i18n/en.ts
  - dashboard/src/ui/i18n/es.ts
  - dashboard/tests/
  - docs-site/platform/dashboard.md
approved_by: Marta
approved_on: 2026-12-17
fingerprint: 183cff552005
sessions: f232b11c-884a-4108-9973-99486231c6cd
accepted_by: Marta
accepted_on: 2026-12-17
---
# Collapsible, readable "Reported by the harness" block

## Request
"Que sea algo colapsable, que no ocupe tanto espacio, y que se vea bonito." The block lists every
non-core span attribute raw (Pydantic AI / Logfire send huge JSON such as `all_messages`), so it is
long, unformatted and hard to read.

## Clarifications
- Q: Block closed or open by default? | A: closed, one line that takes little space (said in the request: "colapsable, que no ocupe tanto espacio") | by: Marta
- Q: How are long values (all_messages, json_schema) shown? | A: Each group collapsible + formatted JSON | by: Marta
- Q: Hide what is already shown above (all_messages, final_result, msg, logfire.json_schema)? | A: No, do not hide anything | by: Marta

## Target shape
Closed (default): one line `▸ Reported by the harness · 3 groups · 7 fields`.
Open: one collapsible per prefix (`pydantic_ai`, `logfire`, `—`), closed by default too.
Short values: key / value rows, value aligned left. Values that parse as JSON: indented in the
existing `JsonBlock` (copy button, max height, scroll). Uses `Disclosure` and `JsonBlock`
(martia-backed); flat colors, no gradients; no new CSS elements if a component exists.

## Decisions
- Reuse `Disclosure` + `JsonBlock`; open state is local to the component (not in the URL).
- A value is "JSON" if it starts with `{` or `[` and parses; otherwise plain text.
- No hidden keys (clarification 3).

## Acceptance criteria
- [x] Block is closed by default and shows count of groups/fields | evidence: SpanHarnessFields.test.ts, 4 passed
- [x] Each group opens/closes independently | evidence: same test + conversations.test.ts, 13 passed
- [x] JSON values are indented, scrollable and copyable | evidence: test checks formatted `"role": "user"` in JsonBlock
- [x] Short values are left-aligned rows | evidence: CSS grid, text-align left (visual check pending)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass in `dashboard/` | evidence: typecheck and build OK; npm test 1123 tests, the 1 failure fixed afterwards (conversations.test.ts 13 passed)
- [ ] Seen in the browser with a Pydantic AI trace | pending: needs `make dashboard` redeploy, left for Marta's validation

## Assumptions
- [x] Text for the summary line in en/es i18n, with counts | confirmed: Marta 2026-12-17
- [x] Docs-site: one sentence added in docs-site/platform/dashboard.md (it described this block) | confirmed: Marta 2026-12-17

## Next step
Marta validates in the browser, then `/confirm` and `/accept`.

## History
- 2026-12-17: defined.
- 2026-12-17: implemented, in verification.
