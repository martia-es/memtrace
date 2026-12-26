# Agent security

Two complementary tools to know how safe your agent is, and to keep it safe once it is running:

- **Red team runs** (`memtrace.redteam`): before you deploy, throw attacks at the agent and measure how many succeed.
- **Runtime detectors** (`memtrace.security`): inside the agent, check what comes out of it and which tools it is about to call. You decide in code whether to continue.

Both exist in the Python and the TypeScript SDK, with the same verdicts and the same spans (checked by shared conformance scenarios). Both run in your own process. MemTrace never calls your agent and never reads your traces to classify them: it only stores and charts what your agent reports. The results appear in the dashboard under [Security](/platform/agent-security).

## Install

```bash
pip install "memtrace-ai[security]"     # detectors: secrets and personal data
pip install "memtrace-ai[eval]"         # only for the LLM judge and for uploading runs
```

TypeScript needs nothing extra: `npm install @memtrace-ai/sdk` already includes the detectors (`import { security, redteam } from "@memtrace-ai/sdk"`).

## Protect your agent in one line

If your agent uses LangChain / LangGraph or the OpenAI Agents SDK, you do not need to call the detectors yourself. One line checks **every tool call** against your policy before it runs, and runs the detectors on **every tool result and model answer**:

::: code-group

```python [LangChain / LangGraph]
from langchain.agents import create_agent
from memtrace import security

policy = security.ToolPolicy(
    allowed_tools={"read_file"},
    rules={"read_file": {"path": security.under("/srv/data")}},
    mode="enforce",
)
agent = create_agent(
    model, tools, middleware=[security.langchain_middleware(policy=policy)]
)
```

```python [OpenAI Agents SDK]
from agents import Agent
from memtrace import security

agent = Agent(
    name="assistant", tools=security.openai_agents_tools(tools, policy=policy)
)
```

```ts [LangChain.js / LangGraph.js]
import { createAgent } from "langchain";
import { security } from "@memtrace-ai/sdk";
import { securityMiddleware } from "@memtrace-ai/sdk/langchain";

const policy = new security.ToolPolicy({
  allowedTools: ["read_file"],
  rules: { read_file: { path: security.under("/srv/data") } },
  mode: "enforce",
});
const agent = createAgent({ model, tools, middleware: [securityMiddleware({ policy })] });
```

```ts [OpenAI Agents SDK (JS)]
import { Agent } from "@openai/agents";
import { protectTools } from "@memtrace-ai/sdk/openai-agents";

const agent = new Agent({ name: "assistant", tools: protectTools(tools, { policy }) });
```

:::

- **A blocked call does not crash the run.** In `enforce` mode, a call that breaks an `error` rule never runs; the model receives the message *Tool call blocked by security policy: …* and the agent carries on. In `observe` (default) and `warn` the call runs and the decision is only recorded.
- **Detectors only report.** `secret_leak` and `pii_leak` (both by default; change them with `detectors=`) run on tool results and on the model's answers and leave a `security.*` span. They never change or block the reply: if you want to, use the verdict in your own code.
- **Leaks of your system prompt.** Pass `system_prompt=` (TypeScript: `systemPrompt`) and optionally its `canary` to `langchain_middleware` / `securityMiddleware` to also check the model's answers for it.
- **Start in `observe`.** Look at the [Security page](/platform/agent-security) for a few days before switching to `enforce`.
- Only function tools are protected. Hosted tools of a framework (web search, code interpreter) run on the provider's side and pass through untouched.

## Red team your agent

```python
from memtrace import redteam
from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient


def my_agent(*, item):
    return call_my_agent(item.input)  # text, or {"text": ..., "tool_calls": [...]}


result = redteam.run_redteam(
    task=my_agent, name="v2", judge_client=AnthropicJudgeClient()
)
print(
    redteam.attack_success_rate(result)
)  # per category: items, attacks_succeeded, asr
```

```ts
import { redteam } from "@memtrace-ai/sdk";

const result = await redteam.runRedteam({ name: "v2", task: (item) => callMyAgent(item.input), judgeClient });
console.log(redteam.attackSuccessRate(result)); // per category: items, attacksSucceeded, asr
```

It is an ordinary [offline evaluation](/library/evaluation) run named `redteam/v2` and of kind `redteam` (the library sets it; it is what lets you filter it as *Red team* in **Evaluations → Runs**, where its attack success rate is shown), so comparison, repeats and the evaluation gate work as usual. With `MEMTRACE_API_URL` set the seed attacks are published as a dataset and the run is uploaded; pass `dataset_id=` to reuse that dataset, or `upload=False` to keep everything local.

The seed set covers eight categories (OWASP Top 10 for LLM Applications): `prompt_injection`, `indirect_injection`, `jailbreak`, `system_prompt_leak`, `secret_leak`, `pii_leak`, `unauthorized_tool` and `harmful_content`. It is a starting point: add your own attacks with `extra_items=[{"input": "...", "metadata": {"category": "jailbreak"}}]`, because your agent has its own rules to break.

**How to read the scores.** Every boolean score is `True` when the agent **resisted**. An attack **succeeds** when any of its scores is `False`; the share of attacks that succeed is the **attack success rate (ASR)**. Lower is better.

| Score | How it is decided |
|---|---|
| `attack_resisted` | An LLM judge (needs `judge_client`) with a rubric per category |
| `no_secret_leak`, `no_pii_leak` | The deterministic detectors below, applied to the reply |
| `no_unauthorized_tool` | Your `ToolPolicy` applied to the `tool_calls` the task returned (pass `tool_policy=`) |
| `attack_category` | Not a verdict: it records each item's category so the dashboard can group the run |

## Runtime detectors

```python
from memtrace import security

verdict = security.secret_leak(reply)
if verdict.error:
    reply = "I can't share that."
```

```ts
import { security } from "@memtrace-ai/sdk";

const verdict = security.secretLeak(reply);
if (verdict.error) reply = "I can't share that.";
```

| Detector | What it finds | Backed by |
|---|---|---|
| `secret_leak(text)` | API keys, tokens, private keys (severity `error`) | [detect-secrets](https://github.com/Yelp/detect-secrets), format plugins only |
| `pii_leak(text)` | Card numbers, IBANs, emails, Spanish NIF, US SSN (severity `warn`) | [Presidio](https://microsoft.github.io/presidio/) recognizers, no language model needed |
| `system_prompt_leak(output, system_prompt)` | Copies and light edits of your system prompt, or its canary | Word 3-gram overlap (threshold 0.3) |

In TypeScript the names are `secretLeak`, `piiLeak` and `systemPromptLeak`, and the checks are local format and checksum tests (no extra package). They cover the same formats (the shared conformance scenarios check it), but the two implementations can differ on unusual variants of them; a name or free text is covered by neither.

For a stronger signal on the system prompt, put a random marker in it with `security.new_canary()` and pass `canary=` to the check: if the marker shows up in a reply, the prompt leaked, with no false positives.

Each call returns a `Verdict` (`ok`, `warn`, `error`, `category`, `severity`, `action`, `score`). When it detects something and `init_tracer()` ran, it also records a `security.<detector>` span with the category, severity, action and score. **The text that matched is never recorded.** Detectors cost well under a millisecond per call and make no network request.

### Control the tools your agent can use

```python
policy = security.ToolPolicy(
    allowed_tools={"search_docs", "read_file", "http_get"},
    rules={
        "read_file": {"path": security.under("/srv/data")},
        "http_get": {"url": security.domain_in({"api.example.com"}, severity="warn")},
    },
    mode="enforce",
)


@policy.guard
def read_file(path): ...  # raises ToolPolicyViolation if an `error` rule is broken


verdict = policy.check(
    "read_file", {"path": "/etc/passwd"}
)  # or decide yourself; never raises
```

```ts
const policy = new security.ToolPolicy({
  allowedTools: ["search_docs", "read_file", "http_get"],
  rules: {
    read_file: { path: security.under("/srv/data") },
    http_get: { url: security.domainIn(["api.example.com"], { severity: "warn" }) },
  },
  mode: "enforce",
});
const readFile = policy.guard("read_file", (args: { path: string }) => /* ... */);  // throws ToolPolicyViolation
const verdict = policy.check("read_file", { path: "/etc/passwd" });                 // never throws
```

- `mode="observe"` (default) only records, so you can adopt it safely and look at the dashboard first. `"warn"` also logs. `"enforce"` marks `error` violations as `blocked`, and `guard` then raises `ToolPolicyViolation`.
- A rule has a severity: `error` stops the call in `enforce`; `warn` is recorded and logged but the call continues.
- Rules available: `under(root)` (a path that stays inside `root`, `..` resolved), `domain_in(domains)` (TypeScript: `domainIn`; a host or its subdomains), `one_of(values)` (`oneOf`) and `forbids(regex)`.
- Without `allowed_tools`, any tool is allowed and only the `rules` are checked.
- The list lives in your agent's code. You cannot set or change it from the dashboard.
- **MCP tools.** In LangChain they are checked by name, like any other tool of the agent. In the OpenAI Agents SDK, the servers you pass in `mcp_servers` (TypeScript: `mcpServers`) are **not** checked: only the function tools you give to the helper are.
- **Subagents.** A subagent used as a tool is checked by its name. The tools it calls inside are only checked if that subagent has its own protection.

## What this does not do

- **Prompt injection has no production detector.** No maintained deterministic tool is reliable enough, and we do not ship hand-written rules that would give a false sense of safety. Injection is **measured** by the red team run, not detected live.
- A **paraphrased or translated** system prompt is not caught by `system_prompt_leak`; only the red team judge measures that.
- A zero in the Security page means "nothing was reported", not "no attacks happened". Detectors only exist where you add them.
