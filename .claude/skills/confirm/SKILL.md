---
name: confirm
description: Confirms the assumptions the agent made without asking (person only)
disable-model-invocation: true
argument-hint: <task-id>
---

The hook has already processed `/confirm $ARGUMENTS` and left a `[method]` message.
Tell the person in one line and follow the `task` skill. If there is no `[method]` message, warn that nothing was recorded.
