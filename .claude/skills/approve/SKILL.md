---
name: approve
description: Approves a task's definition (person only)
disable-model-invocation: true
argument-hint: <task-id>
---

The hook has already processed `/approve $ARGUMENTS` and left a `[method]` message.
Tell the person in one line and follow the `task` skill. If there is no `[method]` message, warn that nothing was recorded.
If the message says "Not recorded" and lists what is missing, do not retry: ask the person those questions
(`task` skill, step 1), record the answers in `## Clarifications` and ask for `/approve` again.
