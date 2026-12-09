---
name: reject
description: Rejects a task's result, with a reason (person only)
disable-model-invocation: true
argument-hint: <task-id>
---

The hook has already processed `/reject $ARGUMENTS` and left a `[method]` message.
Tell the person in one line and follow the `task` skill. If there is no `[method]` message, warn that nothing was recorded.
