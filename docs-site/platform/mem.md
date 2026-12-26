# Mem: learning from failures

Every day Mem looks for **rules that explain the recurring failures** of your agent and turns them into short instructions. Mem proposes, a person approves: nothing reaches the agent without approval.

1. **Find** the problem, with how often it happens per prompt version and example traces.
2. **Write** a rule, with your AI model or by hand.
3. **Approve** it and turn it on in `dev`, `pre` or `pro`.
4. **Measure** whether the failure drops.

## In the dashboard {#learning-in-the-dashboard}

**Analytics › Learning** lists the problems found, the rules waiting for review and the rules you already have.

- **Check Mem** shows what Mem needs to learn from the agent in the selected period: conversations, environment, a signal of how each run ended (in half of them or more), a daily analysis and an AI model.
- On a problem, **Suggest a rule** drafts one with your organization's AI model (Settings › AI model). Only the finding is sent (rule, counts, failing step and error), never a trace. Nothing is saved until you press Save.
- Without an AI model, **Write it myself** opens the same form, and **Draft it from your own code** shows the `memtrace.mem` code for that problem.
- **Approve** asks where the rule starts (`dev`, `pre` or `pro`). You can turn each environment on or off, pause all of them or retire the rule. Editing the text sends it back to review and turns it off.
- A rate limit or a timeout is not fixed with a rule, so the problem offers an alert instead.

## Is the rule working?

For every rule that comes from a detected problem, MemTrace counts how often that failure happens in each environment before and after turning the rule on.

- **Working**: it happens at most half as often as before.
- **Not working**: it does not drop that much. You get a notice in the bell; the rule stays on until you decide.
- **Measuring**: fewer than 30 conversations with the rule.
- **Not measured**: rules written by hand have no failure to count.

"Before" is the 30 days before you turned it on, or what was measured when the problem was found if there are too few conversations. Turning it on again or changing its text starts over. It needs `MEMTRACE_ENVIRONMENT` set in your agent.

## From your code

Your agent reads the rules with `lessons.get`, and you can write them with your own model: see [Mem in the library](/library/mem).
