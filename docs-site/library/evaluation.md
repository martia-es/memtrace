# Offline evaluation

Run your agent against a dataset of examples and score its output, to compare two versions before deploying or to catch a regression. The `memtrace.evaluation` module runs entirely in your own process (a script, a notebook, a CI job). It works without a MemTrace deployment; the platform is needed only if you want to read datasets from it or upload results to it.

::: tip Online evaluation is not covered here
This page is about running an experiment on demand against a dataset you control. Continuously sampling and scoring live production traffic is a separate, not-yet-available feature.
:::

## Install

```bash
pip install "memtrace-ai[eval]"   # MemTrace dataset source, results sink and bundled AnthropicJudgeClient
```

Not needed if you only use local data and `sink=None` and pass your own `LLMClient`.

## Quick start

::: tip TypeScript
Evaluators and judges receive one object (`{ input, output, expectedOutput, metadata }`). A judge uses **your** model through an `LLMClient` (`complete({ system, prompt, model? })`); there is no default provider. As in Python, everything hangs from `evaluation` (`evaluation.runExperiment`, `evaluation.judges.Correctness`), and names are camelCase (`exactMatch`, `expectedOutput`).
:::

::: code-group

```python [Python]
from memtrace import evaluation


def my_agent(*, item):
    return call_my_agent(item.input)


result = evaluation.run_experiment(
    data=[{"input": "2+2?", "expected_output": "4"}],
    task=my_agent,
    evaluators=[evaluation.exact_match],
    name="smoke-test",
    sink=None,  # keep the result in memory
)

for item_result in result.items:
    print(item_result.output, [(s.name, s.value) for s in item_result.scores])
```

```ts [TypeScript]
import { evaluation } from "@memtrace-ai/sdk";

const result = await evaluation.runExperiment({
  data: [{ input: "2+2?", expectedOutput: "4" }],
  task: (item) => callMyAgent(String(item.input)),
  evaluators: [evaluation.exactMatch],
  name: "smoke-test",
});

for (const itemResult of result.items) console.log(itemResult.output, itemResult.scores.map((s) => [s.name, s.value]));
```

:::

For each item in `data`, `run_experiment` calls `task`, then runs every evaluator in `evaluators` on `(input, output, expected_output)`, and returns an `ExperimentResult` with one row per item.

## Generate the script from the platform

You do not have to write the script by hand. In the dashboard, open a dataset and press the code button (`</>`) in the top bar. It only generates the script, it does not run anything. The **Evaluations › Runs** page shows the same steps while you have no runs yet:

1. **Dataset**: the dataset and the version to read (the latest, or a pinned one so the run stays reproducible).
2. **Metrics**, in three groups:
   - No API key: `exact_match`, `contains`, `is_json`, `regex_match` (you type the pattern), `numeric_close` (the margin) and `max_latency` (the seconds).
   - LLM judge (Anthropic key): `Correctness`, `relevance` and one criterion of your own, answered yes/no or from 1 to 5.
   - Embeddings (OpenAI key): `similarity`.

   The download stays disabled while a chosen metric is missing its data.
3. **Agent to call**: the environment (DEV, PRE, PRO) of the agent. The script calls its chat endpoint with the JSON contract declared on the agent card. If the agent declares no chat endpoint, it leaves an `agent()` function for you to fill in.

You get `run_eval.py`, a `.env` and the install commands, with syntax colours (light and dark) and **Copy** / **Download**. Everything is filled in (API URL with the experiment id, dataset id, service name, ingest endpoint, agent URL) except the secrets, which are never shown in the platform: replace `PASTE_YOUR_MEMTRACE_API_KEY` with an agent key (Experiment > API keys) and, depending on the metrics, `PASTE_YOUR_ANTHROPIC_API_KEY` or `PASTE_YOUR_OPENAI_API_KEY`. For agents that require authentication the `.env` also asks for `AGENT_AUTHORIZATION`.

```bash
pip install "memtrace-ai[eval]>=0.5" httpx python-dotenv
python run_eval.py
```

The run appears under **Datasets > your dataset > Runs**, with the version it used and the latency, tokens and cost of each item.

::: tip Metrics that are not offered here
`Faithfulness`, `ContextPrecision`, the retrieval metrics and the agent evaluators (`ToolCalls`, `MaxSteps`, …) need what happens inside the agent's own process, and the script reaches the agent over HTTP. Use them from your own code (see below).
:::

## Writing an evaluator

An evaluator is any callable with `name` set, taking keyword-only arguments:

```python
from memtrace import evaluation


class ExactMatch:
    name = "exact_match"

    def __call__(self, *, output, expected_output):
        return evaluation.Score(
            name=self.name, value=output == expected_output, data_type="boolean"
        )
```

Declare only the arguments you need: `input`, `output`, `expected_output` and `trace_id` are all available, but `run_experiment` passes only the ones your `__call__` declares (or all of them if it takes `**kwargs`). Return one `Score`, or a list of `Score`s if one evaluator computes several metrics.

Built-ins ready to use: `exact_match` and `contains`, plus the ones below. [Retrieval metrics](#retrieval-metrics-recall-k-mrr) and [LLM judges](#llm-as-judge-evaluators) have their own sections.

## Built-in evaluators without a judge

::: code-group

```python [Python]
from memtrace import evaluation

evaluators = [
    evaluation.IsJson(),
    evaluation.JsonSchema({"type": "object", "required": ["city"]}),
    evaluation.RegexMatch(r"\d{5}"),
    evaluation.NumericClose(tolerance=0.01),
]
```

```ts [TypeScript]
import { evaluation } from "@memtrace-ai/sdk";

const evaluators = [
  evaluation.isJson,
  evaluation.jsonSchema({ type: "object", required: ["city"] }),
  evaluation.regexMatch(/\d{5}/),
  evaluation.numericClose({ tolerance: 0.01 }),
];
```

:::

| Score name | True when | Notes |
|---|---|---|
| `is_json` | the whole output is valid JSON | an object or array returned by your agent counts; JSON inside a ``` fence does not |
| `json_schema` | the output is JSON that satisfies the schema | Python: `memtrace-ai[eval]` (`jsonschema`); TypeScript: `npm install ajv` |
| `regex_match` | the pattern is found anywhere in the output | use `^...$` to match the whole output; non-text outputs are matched as compact JSON |
| `numeric_close` | output and `expected_output` are numbers at most `tolerance` apart | absolute tolerance, `0` by default; numbers written as text are accepted; false without `expected_output` |

## Similarity with embeddings

`similarity` scores from 0 to 1 how close in meaning the output is to `expected_output` (cosine similarity of their embeddings). Every item calls your embeddings provider, so it has a cost. Items without `expected_output` get no score.

::: code-group

```python [Python]
from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_embeddings import OpenAIEmbeddingClient

similarity = evaluation.Similarity(client=OpenAIEmbeddingClient())
```

```ts [TypeScript]
const similarity = evaluation.similarity({ client: new evaluation.OpenAIEmbeddingClient() });
```

:::

`OpenAIEmbeddingClient` works with any OpenAI-compatible server (OpenAI, Ollama, vLLM). It reads `OPENAI_API_KEY` and `OPENAI_BASE_URL`, or takes `api_key`, `base_url` (`apiKey`, `baseUrl`) and `model` (default `text-embedding-3-small`); the key is only required for OpenAI itself. For another provider, implement `EmbeddingClient`: `embed(texts)` returns one vector per text. Python: subclass `evaluation.EmbeddingClient`.

## Where the data comes from

`data` accepts:

- **A list you already have**: `[{"input": ..., "expected_output": ...}, ...]`, or a list of `EvalItem`.
- **A local file**: `data=Path("examples.jsonl")`, one `{"input", "expected_output"?, "metadata"?}` JSON object per line, or a `.json` file holding a list of them. It must be a `pathlib.Path`: a plain string is always treated as a dataset id. The result's `dataset_version` is a content fingerprint (`sha256:...`), so two runs over an edited file are told apart.
- **Your own `DatasetSource`**: subclass `evaluation.DatasetSource` and implement `fetch() -> Iterable[EvalItem]`, if you want to pull examples from your own store. It has to inherit the class: `run_experiment` recognizes a source by its type.
- **A dataset id string**: fetched from the MemTrace query API. Needs `pip install "memtrace-ai[eval]"`, `MEMTRACE_API_URL` and `MEMTRACE_API_KEY` (see [Where the results go](#send-them-to-memtrace-dataset-id)). Datasets are created and edited in the platform.

### Dataset versions

Datasets in MemTrace are versioned, and each version is identified by `major.minor`. A version is created when the dataset changes, so a run recorded yesterday stays reproducible even if the dataset is edited today.

`run_experiment(data=dataset_id)` reads the **latest** version at the moment it runs. To re-run exactly what you ran before, pin a version:

```python
run_experiment(
    data="<dataset_id>", dataset_version="2.1", task=my_agent, evaluators=[exact_match]
)
```

`dataset_version` is only valid together with a dataset id. An unknown version raises an HTTP 404 error. The run is recorded against the version the server actually served, even if someone edits the dataset while the experiment runs.

| | Local file | MemTrace dataset |
|---|---|---|
| Data lives in | a `.jsonl` / `.json` file next to your code | MemTrace, edited from the platform |
| Needs | nothing (no stack, no network) | a deployment, `memtrace-ai[eval]`, an agent API key |
| Versions | you manage them (e.g. git); the result carries a content fingerprint | assigned by MemTrace; read the latest or pin a `major.minor` |
| Results | in memory, or your own `sink` | uploaded to MemTrace, recorded against the version used |

### Example: a local file, end to end

```python
import json
from pathlib import Path

from memtrace import evaluation

from memtrace import evaluation

dataset = Path("toy_dataset.jsonl")
dataset.write_text(
    "\n".join(
        json.dumps(row)
        for row in [
            {"input": "2+2?", "expected_output": "4"},
            {"input": "capital of France?", "expected_output": "Paris"},
            {"input": "capital of Spain?", "expected_output": "Madrid"},
        ]
    )
)


def toy_agent(*, item):
    # Deliberately imperfect: gets Spain wrong.
    answers = {
        "2+2?": "4",
        "capital of France?": "Paris",
        "capital of Spain?": "Barcelona",
    }
    return answers.get(item.input, "I don't know")


result = evaluation.run_experiment(
    data=dataset,  # a pathlib.Path -> local file (a plain str would be a dataset id)
    task=toy_agent,
    evaluators=[evaluation.exact_match, evaluation.contains],
    name="toy-agent-local",
    sink=None,  # keep the result in memory; nothing is uploaded
)

for r in result.items:
    print(
        f"{r.item.input!r:25} -> {r.output!r:12}", [(s.name, s.value) for s in r.scores]
    )
print(result.dataset_version, [(s.name, s.pass_rate) for s in result.summary()])
```

It prints one line per item and, at the end, the file's fingerprint (`sha256:...`) with a pass rate of 0.67 for both evaluators.

## Where the results go

The destination depends on where the data came from:

| `data` is | Results go to | What you write |
|---|---|---|
| A dataset id (`"<dataset_id>"`) | MemTrace, to that dataset's runs | nothing: it is the default |
| Local data (list, `Path`, `DatasetSource`) | nowhere, until you choose | `sink=...` |

`sink=None` always means "keep it in memory only". All recipes below are runnable.

### Send them to MemTrace (dataset id)

Set the connection once. The API key is the same agent key used for tracing:

```bash
pip install "memtrace-ai[eval]"
export MEMTRACE_API_URL=http://localhost:3001/api/v1/experiments/<experimentId>
export MEMTRACE_API_KEY=mtk_...
```

| Variable | Value |
|---|---|
| `MEMTRACE_API_URL` | Includes the experiment id, e.g. `http://localhost:3001/api/v1/experiments/<experimentId>` |
| `MEMTRACE_API_KEY` | An agent API key created in the platform |

Create a dataset in the platform (or with the API), note its id and pass it as `data`. There is no `sink=` because uploading is the default for this case:

```python
from memtrace import evaluation


def toy_agent(*, item):
    return {"2+2?": "4", "capital of France?": "Paris"}.get(item.input, "I don't know")


latest = evaluation.run_experiment(
    data="<dataset_id>", task=toy_agent, evaluators=[evaluation.exact_match], name="toy-latest"
)
pinned = evaluation.run_experiment(
    data="<dataset_id>",
    dataset_version="2.0",
    task=toy_agent,
    evaluators=[evaluation.exact_match],
    name="toy-v2.0",
)

print(latest.dataset_version, pinned.dataset_version)  # the versions actually served
```

Both runs appear in the dashboard under **Datasets > your dataset > Runs**, each with the version it used.

Items are uploaded **while the experiment runs**, in batches, each as soon as it finishes, so a slow item never holds the others back. If the process dies midway, the items already computed are kept in MemTrace and the run stays incomplete. A failed batch is retried with the next one. If something is still unsent at the end, `run_experiment` raises `ResultsUploadError`, whose `.result` holds the complete result.

### Upload local data to a MemTrace dataset

With local data there is no default destination, and a run must say which dataset version it belongs to: otherwise it is refused instead of being attributed to "latest". Build the sink yourself and state the version:

```python
from pathlib import Path
from memtrace.adapters.outbound.http.evaluation_api import MemTraceResultsSink

run_experiment(
    data=Path("toy_dataset.jsonl"),
    task=my_agent,
    evaluators=[exact_match],
    name="v2-local-data",
    sink=MemTraceResultsSink(
        "<dataset_id>", version="2.1"
    ),  # reads MEMTRACE_API_URL / MEMTRACE_API_KEY
)
```

You can pass `base_url=` and `api_key=` to `MemTraceResultsSink` (and to `run_experiment` in the dataset-id case) instead of using environment variables.

### Keep it in memory
Nothing leaves your process:


```python
result = run_experiment(
    data=data, task=my_agent, evaluators=[exact_match], name="v1", sink=None
)
```

### Write a JSON file

A plain sink is a subclass of `evaluation.ResultsSink` with `save(result)`; it is called once, at the end:


```python
import json
from pathlib import Path


class JsonFileSink(evaluation.ResultsSink):
    def __init__(self, path):
        self.path = Path(path)

    def save(self, result):
        rows = [
            {
                "input": r.item.input,
                "output": r.output,
                "error": r.error,
                "scores": {s.name: s.value for s in r.scores},
            }
            for r in result.items
        ]
        self.path.write_text(
            json.dumps(
                {
                    "name": result.name,
                    "dataset_version": result.dataset_version,
                    "items": rows,
                },
                indent=2,
            )
        )


run_experiment(
    data=data,
    task=my_agent,
    evaluators=[exact_match],
    name="v1",
    sink=JsonFileSink("results.json"),
)
```

### Stream to a JSONL file

A subclass of `evaluation.IncrementalResultsSink` (`start`, `add`, `finish`) receives each item as it finishes, like MemTrace's own sink. Items arrive in completion order, so each line carries its dataset `index`; a crash keeps everything written so far:

```python
import json


class JsonlStreamSink:
    def __init__(self, path):
        self.path = path

    def start(self, *, name, dataset_version):
        self.file = open(self.path, "w")

    def add(self, index, item_result):
        row = {
            "index": index,
            "input": item_result.item.input,
            "output": item_result.output,
            "scores": {s.name: s.value for s in item_result.scores},
        }
        self.file.write(json.dumps(row) + "\n")
        self.file.flush()

    def finish(self, result):
        self.file.close()


run_experiment(
    data=data,
    task=my_agent,
    evaluators=[exact_match],
    name="v1",
    sink=JsonlStreamSink("results.jsonl"),
)
```

## Reading the results locally

`ExperimentResult` is usable without MemTrace:

```python
print(
    result.dataset_version
)  # "2.1" (MemTrace dataset), "sha256:..." (local file), None (plain list)
print(result.error_count)  # items whose task raised
for s in result.summary():  # one entry per evaluator
    print(s.name, s.pass_rate, s.average, s.count)
```

`pass_rate` is the share of `True` for boolean evaluators, and `average` the mean for numeric ones. Categorical evaluators have neither.

## Measure the noise of an evaluation

An agent and an LLM judge are not deterministic: running the **same** code on the **same** dataset twice can give 70 % and then 75 %. Before you read a +5 between two runs as an improvement, you need to know how much the result moves when nothing changes. Ask for repetitions:

::: code-group

```python [Python]
result = run_experiment(
    data="<dataset_id>",
    task=my_agent,
    evaluators=[exact_match],
    name="prompt-v7",
    repeats=3,  # default 1: one execution, no extra cost
)

for s in result.summary():  # one entry per boolean or numeric evaluator
    print(
        s.name, s.values, s.mean, s.noise
    )  # e.g. exact_match (0.88, 0.92, 0.90) 0.90 0.02
```

```ts [TypeScript]
const result = await evaluation.runExperiment({
  data: { datasetId: "<dataset_id>" }, task: myAgent, evaluators: [evaluation.exactMatch], name: "prompt-v7",
  repeats: 3,          // default 1: one execution, no extra cost
});

for (const s of result.summary()) console.log(s.name, s.values, s.mean, s.noise);   // RepeatedExperimentResult
```

:::

With `repeats=3` the whole experiment runs three times, one after another, in the same call: same code, same dataset version, same evaluators. That is what makes the executions comparable: any difference between them is chance, not something you changed.

- `repeats` goes from 1 to 10. It multiplies the time and the tokens by that number, so ask for it only when you want the measurement. With the default nothing changes.
- You get a `RepeatedExperimentResult` instead of an `ExperimentResult`: `result.executions` holds one `ExperimentResult` per execution, and `result.summary()` gives each evaluator's value per execution (`values`), their `mean` and the `noise`.
- `noise` is the standard deviation of the per-execution results. With two or three executions it is a rough estimate; more repeats make it steadier.
- The dataset is read once, so every execution sees exactly the same items.
- Uploaded to MemTrace, each execution is its own run, and they are linked by a shared group.
- A custom `IncrementalResultsSink` used with `repeats > 1` must accept `repeat=` in `start()`; `run_experiment` refuses to start otherwise, before it spends any call.

## Kind of run

Every run uploaded to MemTrace has a kind, shown as a badge in **Evaluations → Runs** and usable as a filter. It is `quality` unless you say otherwise; the [red team](/library/security#red-team-your-agent) module sets `redteam` for you, so you rarely write it yourself.

```python
run_experiment(data="<dataset-id>", task=my_agent, evaluators=[...], name="v2")                 # kind="quality"
run_experiment(data="<dataset-id>", task=my_agent, evaluators=[...], name="v2", kind="redteam")
```

```ts
await evaluation.runExperiment({ data: { datasetId }, task, evaluators, name: "v2", kind: "redteam" });
```

- The accepted kinds are `quality` and `redteam`. Any other value raises an error (`ValueError` / `RangeError`) before the first call to your agent.
- A custom `IncrementalResultsSink` receives `kind=` in `start()` when it is not `quality`. A sink written before this existed keeps working, but the run is stored as `quality`.

## Latency, tokens and cost

Call `memtrace.init_tracer()` before `run_experiment`. Every item then runs inside its own trace (an `eval.item` span), and the trace id is saved with the result. The platform reads latency, tokens and cost from that trace. Cost needs a model with a known price.

`run_experiment` never initialises the tracer for you. Without a tracer, these figures are simply absent.

## Retrieval metrics (recall@k, MRR)

Label which documents a good retrieval must return, in the item's metadata, and add the evaluators:

```python
from memtrace import evaluation

data = [
    {
        "input": "refund policy?",
        "metadata": {"relevant_docs": ["policy-12", "kb/refunds.md"]},
    }
]
evaluation.run_experiment(
    data=data,
    task=my_rag_agent,
    evaluators=[evaluation.RecallAtK(5), evaluation.MRR(), evaluation.HitRate()],
    name="rag-v3",
)
```

A retrieved chunk counts as relevant when its `id` or `source` is in `relevant_docs`:

- `RecallAtK(k)`: the share of the relevant documents found in the top *k* (`recall_at_5`).
- `MRR()`: the reciprocal rank of the first relevant chunk (`mrr`).
- `HitRate()`: whether at least one relevant chunk was retrieved.

Items without `relevant_docs` get no score instead of a misleading zero.

The chunks are read from your retriever calls while the item runs: LangChain retrievers do this automatically, and otherwise call `memtrace.record_retrieved_chunks(documents)` inside a `retriever` step. They are recorded on the span as `memtrace.retriever.chunks`, in rank order, with `text`, and `id` / `source` / `score` / `metadata` when known. The text and metadata are exported only when [content capture](./configuration#privacy-and-content-capture) is on. The metrics work with or without it.

## LLM-as-judge evaluators

`exact_match` and `contains` only work when the expected output matches the actual output as a string. For open-ended agent output, `memtrace.evaluation.judges` ships evaluators that ask an LLM to judge the result instead:

```python
from memtrace import evaluation
from memtrace.adapters.outbound.llm.anthropic_client import AnthropicJudgeClient

correctness = evaluation.judges.Correctness(client=AnthropicJudgeClient())

result = evaluation.run_experiment(
    data=[{"input": "capital of France?", "expected_output": "Paris"}],
    task=my_agent,
    evaluators=[correctness],
    name="v2",
)
```

- **`Correctness`**: is `output` semantically equivalent to `expected_output`, regardless of wording (unlike `exact_match`).
- **`Faithfulness`**: is every claim in `output` grounded in a source context, with no invented facts. Needs `metadata={"context": "..."}` on the item:
  ```python
  {
      "input": "When was it founded?",
      "expected_output": None,
      "metadata": {"context": "Founded in 1999."},
  }
  ```

Both are plain `Evaluator`s (`Score(source="llm_judge")`), so they go in `evaluators=[...]` alongside `exact_match` and `contains`. Each item makes a real LLM call, parallelized the same way `max_workers` parallelizes `task`, so judged runs cost money and take longer.

## Agent evaluators

These score what your agent **did**, not only its answer. Call `memtrace.init_tracer()` (`initTracer()`) before `run_experiment`: the steps come from the spans traced while each item runs (framework integrations and `trace_step`), with no change to your agent.

::: code-group

```python [Python]
data = [
    {
        "input": "Weather in Vigo?",
        "metadata": {"expected_tools": [{"name": "get_weather", "arguments": {"city": "Vigo"}}]},
    }
]

memtrace.init_tracer(service_name="my-agent")
evaluation.run_experiment(
    data=data,
    task=my_agent,
    name="agent-v1",
    evaluators=[
        evaluation.ToolCalls(),
        evaluation.NoToolLoops(max_repeats=3),
        evaluation.NoToolErrors(),
        evaluation.MaxSteps(10),
        evaluation.MaxLatency(seconds=5),
        evaluation.MaxTokens(2000),
    ],
)
```

```ts [TypeScript]
const evaluators = [
  evaluation.toolCalls(),
  evaluation.noToolLoops({ maxRepeats: 3 }),
  evaluation.noToolErrors,
  evaluation.maxSteps(10),
  evaluation.maxLatency({ seconds: 5 }),
  evaluation.maxTokens(2000),
];
```

:::

| Score name | True when |
|---|---|
| `tool_calls` | the tools in `metadata["expected_tools"]` were called (items without it get no score) |
| `no_tool_loops` | no tool was called more than `max_repeats` times with the same arguments |
| `no_tool_errors` | no tool call failed |
| `max_steps` | at most that many tool and model calls |
| `max_latency` | the task took at most `seconds` |
| `max_tokens` | model calls used at most that many tokens, input plus output |

- Each expected tool is a name or `{"name", "arguments"}`. By default any order is fine, extra calls are allowed and the arguments you give must be among the real ones. `ordered=True` requires that order; `strict=True` allows no extra call or argument.
- Without a tracer only `max_latency` gives a score.
- With `MEMTRACE_CAPTURE_CONTENT=false` arguments are not recorded: expecting arguments is then an error, and loops are detected by tool name only.
- Your own evaluator can declare `trajectory` to receive `duration_seconds` and `steps` (`kind`, `name`, `arguments`, `failed`, `tokens`).

## Your own criterion, relevance and context precision

::: code-group

```python [Python]
from memtrace import evaluation
from memtrace.adapters.outbound.llm.openai_client import OpenAIJudgeClient

client = OpenAIJudgeClient(model="llama3.1", base_url="http://localhost:11434/v1")
judges = evaluation.judges

evaluators = [
    judges.Criteria(name="polite", criteria="The answer is polite", client=client),
    judges.Criteria(name="clarity", criteria="It is understood at first read", scale=True, client=client),
    judges.Relevance(client=client),
    judges.ContextPrecision(client=client),
]
```

```ts [TypeScript]
const { judges } = evaluation;
const client = new judges.OpenAIJudgeClient({ model: "llama3.1", baseUrl: "http://localhost:11434/v1" });

const evaluators = [
  new judges.Criteria({ name: "polite", criteria: "The answer is polite", client }),
  new judges.Criteria({ name: "clarity", criteria: "It is understood at first read", scale: true, client }),
  new judges.Relevance({ client }),
  new judges.ContextPrecision({ client }),
];
```

:::

| Judge | Score | Value |
|---|---|---|
| `Criteria` | the `name` you give it | true / false, or 0 to 1 with `scale` |
| `Relevance` | `relevance` | 0 to 1: does the answer address the question? |
| `ContextPrecision` | `context_precision` | 0 to 1: useful chunks / retrieved chunks |

- On a scale the judge answers 1 to 5, stored as `(n - 1) / 4`: a 4 is `0.75`, with `4/5` in the comment.
- `ContextPrecision` reads the chunks your retriever returned, like the [retrieval metrics](#retrieval-metrics-recall-k-mrr), but needs no labels. Their text is sent to your judge model. Items with no retrieved chunks get no score.
- `OpenAIJudgeClient` works with any OpenAI-compatible server; `model` is required. It reads `OPENAI_API_KEY` and `OPENAI_BASE_URL`, and the key is only required for OpenAI itself.

### Which judge produced a score

Every judge score records the model (`judge_model`) and a short fingerprint of the rubric (`judge_prompt_hash`: the system prompt plus the prompt template, not the per-item text). The model comes from `Correctness(client=..., model="...")` or, if you don't pass one, from the client's `model` attribute. A custom `LLMClient` without it leaves `judge_model` empty.

If the client returns `memtrace.evaluation.judges.LLMReply(text, model=...)` instead of a plain string, the model it reports is what gets recorded. A provider-side change of model then shows up as a judge change too.

Changing the model or editing a judge's prompt changes the hash, so you can tell which runs are comparable.

`AnthropicJudgeClient` is a default, optional client. To use another provider, write your own by subclassing `evaluation.LLMClient` and implementing `complete(*, system, prompt, model=None) -> str`.

