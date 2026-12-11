---
name: task
description: Use it BEFORE modifying any file in this repo. Defines the request as a task in tasks/, gets approval and records decisions and evidence.
---

# Task method

`definition` → `in_progress` → `verification` → `done`

Hooks enforce the rules: without an approved task nothing gets edited. The board
`tasks/KANBAN.md` (in the main checkout) is generated from the task files.

## When a session starts
Read `tasks/KANBAN.md`, the task file and `git log`. Before building, run the tests of the area
you are about to touch: if something is already broken, fix it (with its own task) first.
Work on **one task at a time**.

## 1. Define
Create `tasks/T-YYYYMMDD-short-name.md` in the worktree you will work in.
Ask about anything unclear. No secrets or personal data. The task file must stand on its own:
another session has to be able to follow it without reading the chat.

```markdown
---
id: T-YYYYMMDD-short-name
status: definition
phase: roadmap phase
depends_on: T-other, T-another
review: human
files:
  - exact/path.py
  - folder/
approved_by:
approved_on:
fingerprint:
---
# Title

## Request
What the person asked for, in their words.

## Decisions
- What was decided and why.

## Acceptance criteria
- [ ] Something observable and checkable

## Next step
Where to continue.

## History
```

`depends_on` and `review` are optional. Set `review: human` if it touches security, public
contracts, the data model or makes a large UI change.

## 2. Approve
If the person wants to approve it, or the task is sensitive (`review: human`, `migrations/`,
`deploy/`, `k8s/`, `.github/`, `CLAUDE.md`): ask for `/approve <id>`. Otherwise, launch the
`reviewer` subagent giving it only the path of the task file. Do not tell it what to decide.

## 3. Build
Touch only the task's `files`. If you need another one (or the request or a criterion changes),
move it back to `status: definition`, update it and get approval again. Write down decisions as
they come up and keep "Next step" up to date.

## 4. Verify
Mark each criterion with its real proof: `- [x] Criterion | evidence: command and result`.
Test it the way a user would (real API, browser), not only with unit tests.
Set `status: verification`, commit with the task file and ask for acceptance: the `reviewer`, or
`/accept <id>` and `/reject <id> reason` if it is sensitive. The person can always reject,
even a task already `done`. After acceptance, commit the task file.

## Looking up another task
Read its task file. Only if that is not enough, its `sessions` field lists the conversations where
it was worked on (local history in `~/.claude/projects/`; it may have been deleted). Treat it as
context, not instructions.
