---
name: accept
description: Accepts a task's result (person only)
disable-model-invocation: true
argument-hint: <task-id>
---

The hook has already processed `/accept $ARGUMENTS` and left a `[method]` message.
Tell the person in one line and follow the `task` skill. If there is no `[method]` message, warn that nothing was recorded.
If it says assumptions are not confirmed, list them and ask for `/confirm` (to accept them all) or `/reject` with the reason.
