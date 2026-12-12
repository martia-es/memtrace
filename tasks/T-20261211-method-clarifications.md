---
id: T-20261211-method-clarifications
status: done
phase: Method (tasks/, .claude/)
review: human
files:
  - .claude/hooks/method.py
  - .claude/hooks/test_method.py
  - .claude/skills/task/SKILL.md
  - .claude/skills/approve/SKILL.md
  - .claude/skills/accept/SKILL.md
  - .claude/skills/confirm/SKILL.md
  - .claude/skills/backlog/SKILL.md
  - .claude/agents/reviewer.md
  - tasks/README.md
  - tasks/T-20261211-method-clarifications.md
approved_by: Marta
approved_on: 2026-12-11
fingerprint: eab49c7d0c9a
sessions: c2da62b2-4b3f-4984-b869-4e1ba652e49c
accepted_by: Marta
accepted_on: 2026-12-12
---
# Method: ask before designing, and check the answers before approving

## Request
"Modifica la metodología (skills y todo) para que se hagan más preguntas antes de empezar con el diseño. Fíjate que había cosas que no habíamos aclarado y que tenían que haberse preguntado antes de cerrar una tarea. Hay que tener claro cómo hacerlo y ver si el humano ha respondido todo lo necesario antes de aprobar."

## Context (what went wrong in T-20261211-sdk-python-hexagonal)
The task was approved after one round of questions and then changed its definition four times because the person had to correct things that nobody had asked:
- Where the public packages live (first in the package root, then in `adapters/inbound/sdk/`), and what a "pure" hexagonal layout is, were never asked up front: the agent chose and the person objected afterwards.
- Where the ports live (`application/` first) was decided by the agent and objected to.
- `Protocol` vs `ABC` was never asked; it only came up when the person wanted each class to name its interface explicitly.
- The effect on users of the SDK (their own sources, sinks and clients must now inherit a port) and what was left out (CHANGELOG, `api/` comments, `HttpMemClient` without a port) were found by the agent while building, not agreed.
- An abstract question ("which import path do you want?") got "no entiendo"; a before/after example fixed it. Questions need to show the end state, not describe options.
- The hook only checks that a request, files and criteria exist, so nothing stopped an approval with open design questions.

## Clarifications
- Q: The method files (`.claude/hooks/`, skills, reviewer) are protected and only a person changes them. How do we deliver this? | A: The person lifts the protection for a moment (removes those paths from `PROTECTED` in the running hook of the main checkout, and restores it before merging); the agent then edits them under this approved task | by: Marta
- Q: When are the questions mandatory? | A: Always, except trivial tasks | by: Marta
- Q: How strong is the check before approving? | A: The hook blocks `/approve` (and the reviewer's approval) when something is open, and says what is missing | by: Marta
- Q: What should the agent do when a design decision appears during the build that the definition did not cover? | A: Stop and ask when it changes structure, public contract, conventions or scope; only minor details (internal names, order) are decided alone and recorded as Assumptions | by: Marta
- Q: What counts as trivial? | A: A concrete rule: one file, no change of behaviour, structure or public contract, and no alternatives to choose between. Declared as `none: <reason>` and the reviewer may reject it | by: Marta
- Q: Do assumptions made without asking block closing the task? | A: Yes: the agent lists them in the hand-over, the person confirms them, and `/accept` is not recorded while any is unconfirmed | by: Marta

## Target shape
The task file gets three new sections, in this order, between `Request` and `Decisions`:

```markdown
## Clarifications
- Q: <question> | A: <the person's answer, verbatim or close> | by: <name>
- Q: <question not answered yet> | A: ?
(or, for a trivial task only:)
- none: <why there is nothing to ask>

## Target shape
<the end state, concrete: a file tree for structure; before/after code for an API or import path;
a mock for UI; the commands for a workflow. Not a description of options.>

## Decisions
...

## Assumptions
- [ ] <something the agent decided without asking>
- [x] <already confirmed> | confirmed: <name> <date>
(or: - none)
```

The flow, with who does what:

```
person asks ──► agent reads code + roadmap, then asks (task skill, step 1: the 8 areas)
            ──► rounds of questions until nothing is open, each shown with an example of the end state
            ──► agent writes Clarifications + Target shape, shows the summary in chat
            ──► /approve (person)  ── hook refuses if: no Clarifications, an `A: ?`, a missing `by:`,
                                      no Target shape, or `none:` on a task that is not trivial
            ──► build: new design question? stop, ask, record it, /approve again (the definition changed)
            ──► hand-over: agent lists Assumptions + test plan, status: verification
            ──► /confirm (person) marks the assumptions confirmed ── /accept (person) refused until then
```

The eight areas the agent must cover before writing the definition (task skill, step 1): goal and why; end state with an example; conventions and style (where things live, naming, typing style, patterns); public contract and who breaks; scope (in, out, left pending, files outside `files` that are affected such as docs, changelog, generators, other languages); dependencies and conflicts with other tasks or worktrees; how the person will validate (commands, environment); risks and irreversible steps. For each: "asked and answered", "answered by the request itself" (quote it) or "not applicable" (say why).

Commands after the change: `/approve`, `/confirm` (new), `/accept`, `/reject`.

## Decisions
- **Format is machine-checkable.** Clarification lines are `- Q: … | A: … | by: …`; an open one has `A: ?`; the trivial case is `- none: <reason>`. Assumptions are `- [ ] …` / `- [x] … | confirmed: …`.
- **Trivial is checked mechanically, not by judgement:** `none:` is accepted only if `files` has exactly one entry that is not a folder, the task is not `review: human` and touches nothing sensitive. The reviewer may still reject the reason.
- **`/approve` gate** (and the reviewer's `definition → in_progress`): Clarifications present, no `A: ?`, every answered line has `by:`, `Target shape` non-empty (unless trivial), and the existing request, files and criteria. The message names each missing item. Applies to every task from now on.
- **The fingerprint also covers Clarifications and Target shape**, but only when those sections exist, so tasks approved before this change keep the same fingerprint and keep working. A new answer recorded during the build therefore needs `/approve` again (one line from the person).
- **Grandfathering:** tasks without a `## Clarifications` section are not forced to have `## Assumptions` before `verification`. Tasks that have it must have the section (`- none` is valid) to move to `verification`.
- **Assumptions can only be confirmed by the person.** New command `/confirm <task-id>` (hook-processed, like `/approve`) ticks every pending assumption with the person's name and date. An agent edit that turns a `[ ]` into `[x]` is denied. `/accept` and the reviewer's `verification → done` are refused while one is pending. To refuse one assumption the person uses `/reject <id> <reason>`.
- **Reviewer** gets the same readiness check in `definition`, must refuse a task whose Decisions have no matching Clarification or Assumption, and cannot sign `done` while assumptions are pending.
- **The hand-over message always lists the Assumptions and the test plan**, and tells the person to `/confirm` and then `/accept`.
- **English in the method files**, like the existing ones.
- Not touched: `CLAUDE.md` (sensitive, and it already says to use the `task` skill), `.claude/settings.json` (the existing `UserPromptSubmit` hook already sees `/confirm`).
- Out of scope: the hook cannot see the chat, so it cannot prove the person really gave an answer; it checks that the answer and its author are recorded and the person reads them at `/approve`. Retro-fitting tasks already in flight. A `/ready` pre-check command.

## Acceptance criteria
- [x] `/approve` is not recorded when `Clarifications` is missing or empty, has an `A: ?`, an answer without `by:`, or `Target shape` is empty; the message names what is missing | evidence: `test_approval_is_refused_while_something_is_open` covers six cases (missing section, `A: ?`, no `by:`, no Target shape, no questions, malformed line); each prints "Not recorded" plus the missing item and keeps code edits blocked
- [x] `none: <reason>` is accepted only for one non-folder file, not `review: human`, not sensitive | evidence: `test_none_is_only_for_trivial_tasks` (accepted for one file; refused for a folder, empty reason, two files, `migrations/`, `review: human`, `none:` plus a question) and `test_the_task_file_itself_does_not_count_as_a_second_file`
- [x] The reviewer's `definition → in_progress` applies the same gate | evidence: `test_reviewer_applies_the_same_gate` (refused without Clarifications, allowed with them)
- [x] The fingerprint changes when Clarifications or Target shape change, and is identical to the old one for tasks without those sections | evidence: `test_fingerprint_covers_answers_but_not_old_tasks` (legacy text equals the hash of the old algorithm) and `test_a_new_answer_during_the_build_needs_approval_again`
- [x] A task with `## Clarifications` cannot move to `verification` without an `## Assumptions` section | evidence: `test_verification_needs_the_assumptions_section`
- [x] An agent edit cannot tick an assumption; `/confirm` ticks all with name and date; `/accept` and the reviewer's `done` are refused while one is pending | evidence: `test_only_a_person_confirms_assumptions` and `test_the_reviewer_cannot_touch_assumptions` (agent tick denied, new task with a ticked one denied, reviewer `done` denied, `/accept` says "not confirmed", `/confirm` writes `| confirmed: <name> <date>`, then `/accept` works)
- [x] A task approved before this change still goes to `verification` and `done` as before | evidence: `test_old_tasks_keep_working_without_the_new_sections` (in_progress with the old fingerprint: code edit, verification and `/accept` all work with no new sections)
- [x] Skills `task`, `approve`, `accept`, `confirm` (new), `backlog` and the `reviewer` agent describe the 8 areas, example-first questions, stop-and-ask, the trivial rule, assumptions and `/confirm` | evidence: files rewritten (`task/SKILL.md` has the eight areas, "How to ask", trivial rule, stop-and-ask and the hand-over; `confirm/SKILL.md` created; `reviewer.md` checks answers and assumptions; `tasks/README.md` lists the commands); `.claude/skills/confirm/` added to `PROTECTED` and tested in `test_agent_cannot_schedule_or_run_a_confirmation`
- [x] `python3 .claude/hooks/test_method.py` passes | evidence: "Ran 20 tests ... OK" (12 existing adapted + 8 new)
- [x] Dry run: a new sample task made by following the new `task` skill from scratch is refused by `/approve` with open questions and accepted once answered | evidence: `test_approval_is_refused_while_something_is_open` (refused) followed by `test_full_journey` (the same template with answers is approved, built, verified, rejected, re-verified, confirmed and accepted). Not run with the live hook: the hook running in this session is the old one, so the new gate is exercised only by the tests

## Assumptions
- [ ] Section and field names are in English and exactly as in Target shape (`Clarifications`, `Target shape`, `Assumptions`, `by:`, `confirmed:`).
- [ ] Answering a question during the build costs one more `/approve`, because the fingerprint covers Clarifications; accepted for the safety it gives.
- [ ] `/confirm` confirms all pending assumptions at once; refusing a single one goes through `/reject` with a reason.
- [ ] Tasks that already exist and are approved are left as they are (no retro-fit). A task still in `definition` without Clarifications (for instance `T-20261211-sdk-python-hexagonal` if it goes back) will need them at its next `/approve`.
- [ ] `/confirm` works in any state (definition, in_progress, verification), not only in verification, so the person can confirm early.
- [ ] A `- Q:` line the hook cannot read (no `| A:`) blocks the approval instead of being ignored; answers must fit on one line.
- [ ] The `backlog` skill creates draft tasks with open questions (`A: ?`) and no Target shape; they cannot be approved until asked.
- [ ] `.claude/settings.json` needs no change: the existing `UserPromptSubmit` hook already receives `/confirm`.
- [ ] The test file keeps the old `LEGACY` task text to prove the fingerprint is unchanged; a future change of the old algorithm would need that test updated.

## Next step
Person validates (test plan in the hand-over message) and runs `/confirm` on the assumptions, then merge to main. Before merging, the person restores the main checkout's hook with `git checkout .claude/hooks/method.py` (it has `PROTECTED = ()` right now).

## History
- 2026-12-11: defined in worktree `.claude/worktrees/method-clarifications`, branch `chore/method-clarifications`.
