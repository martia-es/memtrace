---
id: T-20261214-ai-reply-label
status: done
phase: 1
files:
  - dashboard/src/domain/span-io.ts
  - dashboard/tests/domain/span-io.test.ts
approved_by: Marta
approved_on: 2026-12-14
fingerprint: d0375719d46b
sessions: 0d7dfc55-3a68-4806-a220-a47c4a263fe1
accepted_by: agent:reviewer
accepted_on: 2026-12-14
---
# Label the assistant reply as AI in the span panel

## Request
"me gustaria que igual que para el mensaje del humano sale "user", para el de la IA salga "AI"" (screenshot of a `blocked_message` span).

## Clarifications
- Q: Where should "AI" appear: the `reply` field in Input and the plain text Output, only `reply`, or every text output? | A: "Ambos (Recommended)": `reply` shows as AI, and also the Output when it is that same text; other steps' outputs stay "Content". | by: Marta

## Target shape
```
Input                      Input
  User     message           User  message
  Content  reply       →     AI    reply
Output                     Output
  Content  output            AI    output
```

## Decisions
- In `spanIo`, a `reply` key of a flat object gets role `assistant` (mirrors `message` → `user`).
- A plain text output equal to that `reply` gets role `assistant` too.
- UI-only change: no docs-site or ADR; merged directly (CLAUDE.md).

## Acceptance criteria
- [x] Input with `message` and `reply` renders User and AI | evidence: `npx vitest run` 1055 passed (new test in span-io.test.ts); `npm run typecheck` clean
- [x] Output equal to `reply` renders AI; a different output stays "Content" | evidence: same run, both new tests pass

## Assumptions
- none

## Next step
Review and merge.

## History
- 2026-12-14 reviewer: done. Re-ran `vitest run` (1055 passed) and `vue-tsc --noEmit` (clean) on a copy of dashboard/ and api/; mounted SpanInspector with a blocked_message span: "User message, AI reply, AI output", and "Content output" when the output differs. Not checked in a deployed browser.
