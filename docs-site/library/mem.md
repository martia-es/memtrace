# Mem: lessons and fixes from recurring failures

MemTrace's discovery worker finds **rules that explain recurring failures** of your agent (shown in Analytics › Learning, with how often each fails per prompt version). `memtrace.mem` turns one of those findings into a short **lesson** or into a **prompt draft**, written by **your own LLM**: MemTrace never holds your provider key.

```python
from memtrace import mem
from memtrace.adapters.outbound.llm.anthropic_client import (
    AnthropicJudgeClient,
)  # pip install "memtrace-ai[eval]"

llm = AnthropicJudgeClient()
finding = mem.findings()[0]  # the last discovery run of this agent

lesson = mem.distill(finding, llm)  # one reviewable instruction
print(lesson.title, "→", lesson.guidance)

saved = mem.save(lesson)  # proposed in MemTrace, waiting for a person
print(saved.lesson_id, saved.status)  # "proposed"

draft = mem.propose_fix(
    finding, "weather-system", llm
)  # saved as a draft of that prompt
print(f"Draft v{draft.version} saved: review it in MemTrace")
```

- `mem.findings()` returns the findings with the rule, the failure rate, the step and error where it breaks, the occurrence per prompt version and example trace ids. `since=` / `until=` (ISO dates) narrow the range.
- `mem.distill(finding, llm)` returns a `Lesson` (`title`, `guidance`, `situation`, `failure`, `rationale`, the `match` and the example traces as evidence). An answer that is not valid JSON, empty or too long raises `LessonError`.
- `mem.save(lesson)` proposes it in MemTrace (state `proposed`) with the finding's metrics and example traces. A person reviews it and a technical person approves it; **nothing reaches the agent until it is approved and turned on**. `match` says when the lesson applies (`{"tools": [...]}`, also `errorCategories` and `intents`) and by default is the tool where the finding breaks, taken from the finding and not from the model. If the finding has no tool (a silent failure or a model error), pass it: `mem.save(lesson, match={"intents": ["booking"]})`. There is one lesson per finding: saving it again raises `MemSourceError`, also after someone dismissed it.
- **`source=`**: `findings` and `save` read from and write to MemTrace by default. Pass any `MemSource` (a subclass implementing `findings`, `save_lesson` and `close`) to use another store, or `mem.InMemoryMemSource([...])` to work locally and in tests.
- `mem.propose_fix(finding, name, llm)` distills the lesson and applies it to the prompt through the same flow as [`prompts.propose_fix`](prompts#propose-a-fix-with-your-own-model): a **draft** with the example traces as its origin. A person tests it and publishes it; it still goes through the promotion policy.
- **What the model sees**: only the finding (rule, counts, decisive step, normalized error), never a trace or a user's message. The lesson is generated text and never quotes users.
- Not every finding is a prompt problem: a rate limit or an expired key is fixed outside the prompt. Review the finding before proposing a fix.

## Learning in the dashboard

**Analytics › Learning** lists the problems found, the rules waiting for review and the rules you already have.

- **Check Mem** shows what Mem needs to learn from the agent in the selected period: conversations, environment, a signal of how each run ended (in half of them or more), a daily analysis and an AI model.
- On a problem, **Suggest a rule** drafts one with your organization's AI model (Settings › AI model). Only the finding is sent (rule, counts, failing step and error), never a trace. Nothing is saved until you press Save.
- Without an AI model, **Write it myself** opens the same form, and **Draft it from your own code** shows the `memtrace.mem` code for that problem.
- **Approve** asks where the rule starts (`dev`, `pre` or `pro`). You can turn each environment on or off, pause all of them or retire the rule. Editing the text sends it back to review and turns it off.
- A rate limit or a timeout is not fixed with a rule, so the problem offers an alert instead.

## Use the rules in your agent

Put `{{lessons}}` in your prompt and fill it with the rules that are on in the agent's environment:

```python
from memtrace import lessons, prompts

prompt = prompts.get("weather-system")
rules = lessons.get(tools=["get_forecast"])  # every filter is optional
system = prompt.compile(city=city, lessons=rules.text)
```

```ts
import { lessons, prompts } from "@memtrace-ai/sdk";

const rules = await lessons.get({ tools: ["get_forecast"] });
const system = prompt.compile({ city, lessons: rules.text });
```

- `rules.text` has one `- rule` per line and is empty when there are none; `rules.items` has each rule's `id`, `version`, `title` and `guidance`.
- The environment is `MEMTRACE_ENVIRONMENT`; pass `environment=` to choose another. Filters: `tools`, `intents`, `error_categories` (`errorCategories` in TypeScript). Without filters you get every rule that is on; with them, those matching at least one. At most 10 rules and 2,000 characters, the most recently turned on first.
- Answers are cached for a minute. If MemTrace cannot be reached you get the last known rules, or none: it never raises.
- Call it inside the turn so the trace records which rules were used (`memtrace.lessons`). In Python async code use `await lessons.aget(...)`.

## Try a rule before approving it

On a rule that is not approved yet, **Try before turning on** takes up to 10 conversations that went wrong and sends their first message again to your agent, in a non-production environment, with the rule. You see both answers and mark whether it was fixed; the marks are not saved.

The agent needs the same setup as the [prompt playground](prompts): a chat endpoint in MemTrace, `MEMTRACE_ALLOW_PROMPT_OVERRIDE=true`, the override middleware and a call to `lessons.get()`. Its tools really run. These runs are left out of Mem.

## Is the rule working?

For every rule that comes from a detected problem, MemTrace counts how often that failure happens in each environment before and after turning the rule on.

- **Working**: it happens at most half as often as before.
- **Not working**: it does not drop that much. You get a notice in the bell; the rule stays on until you decide.
- **Measuring**: fewer than 30 conversations with the rule.
- **Not measured**: rules written by hand have no failure to count.

"Before" is the 30 days before you turned it on, or what was measured when the problem was found if there are too few conversations. Turning it on again or changing its text starts over. It needs `MEMTRACE_ENVIRONMENT` set in your agent.

## Tell Mem how a run ended

Mem estimates whether a run failed from errors, retry loops, evaluator scores and 👍/👎. A run with **none of those signals is `unknown`**, not "ok": an agent that answers badly without an error would otherwise look correct and distort the rules. If your agent knows the result, put it on the root span of the trace (OpenTelemetry attribute, any language):

```python
span.set_attribute("memtrace.outcome", "success")  # or "failure"
```

`success` and `failure` are the only values; anything else is ignored. If the note contradicts another signal (the agent says `success` but a span failed, or a user voted 👎), the run is marked for review and is left out of the discovery until a person decides. The attribute is not stored as context of the run.

Needs `pip install "memtrace-ai[eval]"`, `MEMTRACE_API_URL` (with the experiment id) and `MEMTRACE_API_KEY`. The lessons are managed through the [Mem lessons endpoints](../platform/api#mem-lessons-adr-104) (review, approve, edit as a new version).
