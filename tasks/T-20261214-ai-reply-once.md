---
id: T-20261214-ai-reply-once
status: done
phase: 1
files:
  - dashboard/src/domain/span-io.ts
  - dashboard/tests/domain/span-io.test.ts
approved_by: Marta
approved_on: 2026-12-14
fingerprint: c3359ca78891
sessions: 0d7dfc55-3a68-4806-a220-a47c4a263fe1
accepted_by: agent:reviewer
accepted_on: 2026-12-14
---
# Show the assistant reply only once, in Output

## Request
"no quiero repetir el mensaje de la IA 2 veces. solo al final en el output" (screenshot of a `blocked_message` span).

## Clarifications
- Q: Where should the AI message appear when it is in both Input and Output? | A: "solo al final en el output" | by: Marta

## Target shape
```
Input                       Input
  User  message               User  message
  AI    reply        →      Output
Output                        AI    output
  AI    output
```

## Decisions
- In `spanIo`, drop the input `reply` block when a text output repeats it.
- UI-only change: no docs-site or ADR; merged directly (CLAUDE.md).

## Acceptance criteria
- [x] With `reply` equal to the output, the reply shows only in Output, as AI | evidence: `npx vitest run` 1055 passed (span-io.test.ts updated); `npm run typecheck` clean
- [x] With a different output, `reply` stays in Input | evidence: `npx vitest run` 1055 passed (span-io.test.ts updated); `npm run typecheck` clean

## Assumptions
- [x] A `reply` that differs from the output stays in Input, so no text is lost | confirmed: Marta 2026-12-14
- [x] The JSON tab keeps showing the raw input, including `reply` | confirmed: Marta 2026-12-14

## Next step
Confirm assumptions, review and merge.

## History
- 2026-12-14, reviewer: done. Re-run on commit a4361b8: vitest 1055 passed, `vue-tsc` clean, build ok; both criteria checked with `spanIo`. The Conversation thread (`traceThread`) also shows the reply once. Not checked in a browser.
