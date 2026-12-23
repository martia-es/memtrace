# Examples

Runnable agents that use the Python SDK.

| Folder | What it is |
|---|---|
| [`weather_assistant/`](weather_assistant/README.md) | Reference agent with API and web UI (port 8000) |
| [`rag_assistant/`](rag_assistant/README.md) | FAQ RAG agent with API and web UI (port 8001) |
| [`scripts/`](scripts/) | Short scripts, listed below |

`make assistants` starts both agents. Run every command from the root of the repository.

## Setup

```bash
python3 -m venv .venv && source .venv/bin/activate    # Python 3.11 or later
pip install -e sdk/python
```

Each example lists the extra packages it needs. To send traces to MemTrace, create an API key in the dashboard (**Experiment → API keys**) and put the block it generates in a `.env` file at the root ([Authentication](../docs-site/library/authentication.md)).

## The scripts

| Example | What it shows | Run | Needs |
|---|---|---|---|
| [`01_raw_agent.py`](scripts/01_raw_agent.py) | A simulated agent instrumented by hand with `trace_step` and `trace_llm_call`. | `python examples/scripts/01_raw_agent.py` | Nothing else |
| [`02_multi_step_agent.py`](scripts/02_multi_step_agent.py) | A simulated multi-step agent (retriever, LLM, tools and a session) that generates varied traces for the dashboard. | `python examples/scripts/02_multi_step_agent.py` | No provider API key |
| [`03_langchain_agent_auto.py`](scripts/03_langchain_agent_auto.py) | A LangChain agent traced automatically, with personal data masked. | `python examples/scripts/03_langchain_agent_auto.py` | `pip install -e "sdk/python[langchain,pii]" langchain-google-genai python-dotenv`, `python -m spacy download en_core_web_sm`, `GOOGLE_API_KEY` |
| [`03_langchain_agent_manual.py`](scripts/03_langchain_agent_manual.py) | A LangChain agent with an input guardrail traced step by step. | `python examples/scripts/03_langchain_agent_manual.py` | `pip install -e "sdk/python[langchain]" langchain-google-genai python-dotenv`, `GOOGLE_API_KEY` |
| [`04_pydantic_ai_agent_auto.py`](scripts/04_pydantic_ai_agent_auto.py) | A Pydantic AI agent with automatic instrumentation. | `python examples/scripts/04_pydantic_ai_agent_auto.py` | `pip install -e "sdk/python[pydantic-ai]" "pydantic-ai-slim[anthropic]" python-dotenv`, `ANTHROPIC_API_KEY` |
| [`04_pydantic_ai_agent_manual.py`](scripts/04_pydantic_ai_agent_manual.py) | A Pydantic AI agent instrumented by hand. | `python examples/scripts/04_pydantic_ai_agent_manual.py` | `pip install -e "sdk/python[pydantic-ai]" "pydantic-ai-slim[anthropic]" python-dotenv`, `ANTHROPIC_API_KEY` |
| [`04_pydantic_ai_agent_test.py`](scripts/04_pydantic_ai_agent_test.py) | A fake LLM call, to check that traces arrive without spending model quota. | `python examples/scripts/04_pydantic_ai_agent_test.py` | `pip install -e "sdk/python[pydantic-ai]" "pydantic-ai-slim[anthropic]" python-dotenv`, `ANTHROPIC_API_KEY` (the agent is created but not called) |
| [`05_eval_dataset_source_local.py`](scripts/05_eval_dataset_source_local.py) | An offline evaluation against a dataset in a local file. | `python examples/scripts/05_eval_dataset_source_local.py` | No MemTrace stack, no network |
| [`05_eval_dataset_source_memtrace.py`](scripts/05_eval_dataset_source_memtrace.py) | An evaluation against a dataset stored in MemTrace, pinned to a version. | `python examples/scripts/05_eval_dataset_source_memtrace.py` | `pip install -e "sdk/python[eval]"`, a running stack, `MEMTRACE_API_URL`, `MEMTRACE_API_KEY` |
| [`06_eval_retrieval_metrics.py`](scripts/06_eval_retrieval_metrics.py) | Recall@k, MRR and hit rate of the retrieval step of a toy RAG agent. | `python examples/scripts/06_eval_retrieval_metrics.py` | `pip install -e "sdk/python[eval]"`, a running stack, `MEMTRACE_API_URL`, `MEMTRACE_API_KEY` |
| [`07_langchain_react_banking_guardrails.py`](scripts/07_langchain_react_banking_guardrails.py) | A banking assistant (LangChain ReAct) with its own input and output guardrails. | `python examples/scripts/07_langchain_react_banking_guardrails.py` | `pip install -e "sdk/python[langchain]" langchain-google-genai python-dotenv`, `GOOGLE_API_KEY` or `GEMINI_API_KEY` |
| [`08_agent_security.py`](scripts/08_agent_security.py) | Runtime security detectors and a tool policy, followed by a red team run. | `python examples/scripts/08_agent_security.py` | `pip install -e "sdk/python[eval,security]"`, a running stack; `ANTHROPIC_API_KEY` is optional |
