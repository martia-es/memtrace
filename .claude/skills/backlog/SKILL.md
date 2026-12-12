---
name: backlog
description: Turns the current phase of docs/roadmap.md into task files for the kanban. Use it when the person asks to plan the roadmap or create the tasks.
argument-hint: <roadmap phase>
---

# From roadmap to kanban

1. Read `docs/roadmap.md` and `tasks/KANBAN.md`. Phase: `$ARGUMENTS`; if not given, ask for it.
2. If the phase does not clearly say what is wanted, ask. The person defines the scope.
3. Compare with the code: do not create tasks for things that already exist or already have a file.
4. Create one file per task (format in the `task` skill), with `status: definition`, only for that
   phase. Each must fit in one session and be testable on its own. Set `depends_on`.
5. A backlog task is only a draft: leave `## Clarifications` with the open questions as `- Q: ... | A: ?`
   and no Target shape. The questions are asked (`task` skill, step 1) when the task is picked up, not now,
   and the hook will not let it be approved until they are answered.
6. Show the ordered list and wait for the person to review it before approving any.
