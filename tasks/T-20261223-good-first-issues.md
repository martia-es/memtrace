---
id: T-20261223-good-first-issues
status: done
phase: Trace (documentation and tests)
files:
  - examples/README.md
  - docs-site/
  - sdk/typescript/CHANGELOG.md
  - sdk/typescript/README.md
  - api/tests/domain/framework.test.ts
  - api/tests/domain/markdown.test.ts
approved_by: Marta
approved_on: 2026-12-23
fingerprint: e4542f2db8b4
sessions: 72217f15-6974-4cc4-a55c-f19a61189246
accepted_by: Marta
accepted_on: 2026-12-23
---
# Resolve the open GitHub issues #77-#83

## Request
"puedes ver las issues que tenemos pendientes en GitHub y resolverlas?"

## Clarifications
- Q: The seven open issues (#77-#83) are "good first issue". Which ones do I solve? | A: Las 7 (Recomendado) | by: Marta
- Q: How do I group the changes? | A: Una sola rama (Recomendado) | by: Marta
- Q: #83 asks for a GitHub comment about per-environment access control. Who publishes it? | A: Borrador y tú validas (Recomendado) | by: Marta

## Target shape
```
examples/README.md                      #77 every example: one sentence, run command, extras
docs-site/library/troubleshooting.md    #78 401, 403, late spans: symptom, cause, fix
docs-site/.vitepress/config.ts          #78 sidebar entry
docs-site/...                           #79 fix of the TypeError in the build
sdk/typescript/CHANGELOG.md             #80 same format as the Python one
sdk/typescript/README.md                #80 link to it
api/tests/domain/framework.test.ts      #81
api/tests/domain/markdown.test.ts       #82
```
#83: a draft comment shown in the chat; posted only after Marta's ok. No files.

## Decisions
- One branch `docs/good-first-issues`, one commit per issue with `Closes #N` (clarification 2).
- #82: the tests describe the current parser; no code change.

## Acceptance criteria
- [x] #77: `examples/README.md` lists every example with sentence, command and extras; `python3 scripts/check-md-links.py` passes | evidence: 12 scripts in the table; link check OK, 291 files. The commands were not executed.
- [x] #78: troubleshooting page covers 401, 403 and late spans and is in the sidebar; docs build succeeds | evidence: messages taken from `ingest-gateway.ts`; build complete
- [x] #79: `npm ci && npm run build` in `docs-site/` prints no error, and the cause is written down | evidence: 0 lines with "error". Cause: in `platform/deploy-setup.md` an inline code with `${{ github.event... }}` was evaluated by Vue; fixed with `<code v-pre>`
- [x] #80: the CHANGELOG lists the released versions; the SDK README links to it | evidence: 0.1.0 to 0.4.0 match `npm view @memtrace-ai/sdk versions`; link check OK
- [x] #81 and #82: new tests cover the cases of each issue; `npm test` passes in `api/` | evidence: 1507 passed, 278 skipped; `npm run typecheck` clean
- [x] #83: draft comment shown to Marta | evidence: in the handover message

## Assumptions
- [x] Docs, changelog and tests are written in English, like the rest of the repo | confirmed: Marta 2026-12-23
- [x] The dates and changes of each TypeScript version come from the git history and npm | confirmed: Marta 2026-12-23
- [x] The `examples/` commands list the extra packages inferred from each script's imports, without running them | confirmed: Marta 2026-12-23

## Next step
Marta validates the branch and the #83 comment draft; then `/confirm`, `/accept` and merge.

## History
