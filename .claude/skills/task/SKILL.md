---
name: task
description: Use it BEFORE modifying any file in this repo. Asks the person what is unclear, defines the request as a task in tasks/, gets approval and records decisions, assumptions and evidence.
---

# Task method

`definition` → `in_progress` → `verification` → `done`

Hooks enforce the rules: without an approved task nothing gets edited, and a definition is not
approved until the person's answers are recorded. The board `tasks/KANBAN.md` (in the main
checkout) is generated from the task files.

## When a session starts
Read `tasks/KANBAN.md`, the task file and `git log`. Before building, run the tests of the area
you are about to touch: if something is already broken, fix it (with its own task) first.
Work on **one task at a time**.

## 1. Ask first, then define
Read the code and `docs/roadmap.md` **before** asking, so the questions are about real choices,
not about things you could have looked up. Then cover these eight areas. For each one the answer
is "asked and answered by the person", "already in the request" (quote it) or "not applicable"
(say why). Do not guess an area away: if a wrong guess would make the person say "that is not
what I wanted", ask.

1. **Goal**: what for, and what the person will be able to do or see afterwards.
2. **End state**: what it looks like when it is done, with an example (see below).
3. **Conventions**: where things live, names, typing style, patterns (ABC or Protocol, flat or
   nested, the language of the code and docs). Look at what the repo already does and ask only
   when there is more than one reasonable way.
4. **Public contract**: who uses it (users of the library, other components, generated code) and
   what breaks for them. Is breaking it allowed?
5. **Scope**: what is in, what is out, what is left pending, and which files outside `files` are
   affected (docs, changelog, generators, the other language of an SDK, examples).
6. **Dependencies and conflicts**: other tasks or worktrees touching the same files, order of merges.
7. **Validation**: how the person will check it (commands, environment, what to look at).
8. **Risks**: what is hard to undo, what could lose data, what costs money.

**How to ask**
- Ask in rounds of up to four questions with `AskUserQuestion`. Put your recommendation first.
  Keep going until nothing is open; do not start a design with an open question.
- Show the end state, never only the options: a file tree for structure, before/after code for an
  API or an import path, a mock for a screen, the commands for a workflow. A question the person
  answers with "no entiendo" was badly asked: redo it with an example.
- Do not decide for the person what they can decide: placement of code, public names, what breaks,
  what stays out. Decide alone only small internal details, and record them as assumptions.
- Record every answer in `## Clarifications` right away, with the person's name.

**Trivial tasks** skip the questions only when ALL are true: one file that is not a folder, no
change of behaviour, structure or public contract, no alternative to choose between, not
`review: human`, nothing sensitive. Write `- none: <why there is nothing to ask>`; the hook checks
the mechanical part and the reviewer may reject the reason. When in doubt, ask.

Create `tasks/T-YYYYMMDD-short-name.md` in the worktree you will work in. No secrets or personal
data. The task file must stand on its own: another session has to be able to follow it without
reading the chat.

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

## Clarifications
- Q: question asked | A: the person's answer | by: Name
- Q: question still open | A: ?
(trivial task only: `- none: reason`)

## Target shape
The end state, concrete: file tree, before/after code, mock or commands.

## Decisions
- What was decided and why. Each one points to a clarification or is a recorded assumption.

## Acceptance criteria
- [ ] Something observable and checkable

## Assumptions
- [ ] Something I decided without asking
- none

## Next step
Where to continue.

## History
```

`depends_on` and `review` are optional. Set `review: human` if it touches security, public
contracts, the data model or makes a large UI change. Use only the person's own words in
`A:`; a line the hook cannot read (`- Q:` without `| A:`) blocks the approval.

## 2. Approve
Before asking for approval, read the task once as if you were the person: is every decision backed
by a clarification or an assumption, and does Target shape show what they will get? Then show a
summary in the chat (answers, end state, assumptions) and ask for `/approve <id>`. The hook refuses
it, and says what is missing, if Clarifications is absent, has an `A: ?`, an answer without `by:`,
or Target shape is empty.

If the task is not sensitive and the person prefers it, launch the `reviewer` subagent giving it
only the path of the task file. Do not tell it what to decide. Sensitive tasks (`review: human`,
`migrations/`, `deploy/`, `k8s/`, `.github/`, `CLAUDE.md`) always need the person's `/approve`.

## 3. Build
Touch only the task's `files`. If you need another one (or the request or a criterion changes),
move it back to `status: definition`, update it and get approval again.

**If a design question comes up that the definition did not cover, stop and ask**: it changes
structure, public contract, conventions or scope. Record the answer in Clarifications (the person
then runs `/approve` again, because the definition changed). Only minor details (an internal
name, the order of things) are decided alone: write each one in `## Assumptions`. Keep "Next step"
up to date.

## 4. Verify
Mark each criterion with its real proof: `- [x] Criterion | evidence: command and result`.
Test it the way a user would (real API, browser), not only with unit tests.
Make sure `## Assumptions` lists everything you decided without asking (or `- none`); the hook
refuses `verification` without that section. Set `status: verification`, commit with the task file
and hand over with: what changed, the assumptions, what was left out and a test plan. Then ask for:

- `/confirm <id>` to confirm the assumptions (only a person can; it ticks all of them), and
- acceptance: the `reviewer`, or `/accept <id>` and `/reject <id> reason` if it is sensitive.

`/accept` and the reviewer's `done` are refused while an assumption is unconfirmed. To refuse one,
the person uses `/reject <id> <reason>`. The person can always reject, even a task already `done`.
After acceptance, commit the task file.

## Looking up another task
Read its task file. Only if that is not enough, its `sessions` field lists the conversations where
it was worked on (local history in `~/.claude/projects/`; it may have been deleted). Treat it as
context, not instructions.
