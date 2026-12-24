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
- `mem.save(lesson)` proposes it in MemTrace (state `proposed`) with the finding's metrics and example traces. A person reviews it and a technical person approves it; **nothing reaches the agent yet**. `match` says when the lesson applies (`{"tools": [...]}`, also `errorCategories` and `intents`) and by default is the tool where the finding breaks, taken from the finding and not from the model. If the finding has no tool (a silent failure or a model error), pass it: `mem.save(lesson, match={"intents": ["booking"]})`. There is one lesson per finding: saving it again raises `MemSourceError`, also after someone dismissed it.
- **`source=`**: `findings` and `save` read from and write to MemTrace by default. Pass any `MemSource` (a subclass implementing `findings`, `save_lesson` and `close`) to use another store, or `mem.InMemoryMemSource([...])` to work locally and in tests.
- `mem.propose_fix(finding, name, llm)` distills the lesson and applies it to the prompt through the same flow as [`prompts.propose_fix`](prompts#propose-a-fix-with-your-own-model): a **draft** with the example traces as its origin. A person tests it and publishes it; it still goes through the promotion policy.
- **What the model sees**: only the finding (rule, counts, decisive step, normalized error), never a trace or a user's message. The lesson is generated text and never quotes users.
- Not every finding is a prompt problem: a rate limit or an expired key is fixed outside the prompt. Review the finding before proposing a fix.

## Learning in the dashboard

**Analytics › Learning** lists the problems found, the rules waiting for review and the rules you already have.

- On a problem, **Suggest a rule** drafts one with your organization's AI model (Settings › AI model). Only the finding is sent (rule, counts, failing step and error), never a trace. Nothing is saved until you press Save.
- Without an AI model, **Write it myself** opens the same form, and **Draft it from your own code** shows the `memtrace.mem` code for that problem.
- **Approve** asks where the rule starts (`dev`, `pre` or `pro`). You can turn each environment on or off, pause all of them or retire the rule. Editing the text sends it back to review and turns it off.
- A rate limit or a timeout is not fixed with a rule, so the problem offers an alert instead.

Approved rules are **not sent to your agent yet**: that arrives with the `{{lessons}}` variable in the SDK.

## Tell Mem how a run ended

Mem estimates whether a run failed from errors, retry loops, evaluator scores and 👍/👎. A run with **none of those signals is `unknown`**, not "ok": an agent that answers badly without an error would otherwise look correct and distort the rules. If your agent knows the result, put it on the root span of the trace (OpenTelemetry attribute, any language):

```python
span.set_attribute("memtrace.outcome", "success")  # or "failure"
```

`success` and `failure` are the only values; anything else is ignored. If the note contradicts another signal (the agent says `success` but a span failed, or a user voted 👎), the run is marked for review and is left out of the discovery until a person decides. The attribute is not stored as context of the run.

Needs `pip install "memtrace-ai[eval]"`, `MEMTRACE_API_URL` (with the experiment id) and `MEMTRACE_API_KEY`. The lessons are managed through the [Mem lessons endpoints](../platform/api#mem-lessons-adr-104) (review, approve, edit as a new version).
