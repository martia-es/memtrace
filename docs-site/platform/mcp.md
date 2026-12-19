# Use MemTrace from Claude Code (MCP)

Connect **your own Claude Code** to MemTrace so it can read your traces, conversations, prompts, datasets and evaluations and answer questions about them ("why did this trace fail?", "which prompt version is in production?"). It reads with **your permissions**: it can see exactly what you see in the dashboard, and nothing else. It is **read-only**: it cannot change anything.

Claude Code runs on your machine with your own Claude account. MemTrace never sees or stores your Claude login.

## 1. Create an access token

1. Open **Settings** and, in the scope menu, choose **Access tokens**.
2. Give it a name (for example *My laptop*), choose how long it lasts (30 to 365 days) and click **Create token**.
3. Copy the command that appears. The token is shown **only once**; if you lose it, revoke it and create another.

You can have up to 10 active tokens. **Revoke** a token at any time and it stops working immediately. The list shows when each one was last used.

## 2. Connect Claude Code

Paste the command from the screen in your terminal. It looks like this:

```bash
claude mcp add --transport http memtrace https://<your-memtrace>/api/mcp \
  --header "Authorization: Bearer mt_pat_..."
```

Then start `claude` and ask, for example:

- *What experiments can I see in MemTrace?*
- *Show me the traces with errors from the last day in Weather bot and tell me what failed.*
- *Which prompt versions does the support agent have, and how did the latest one do in its last evaluation run?*

## What it can read

| Area | Tools |
|---|---|
| Experiments | `list_experiments`, `get_overview` (traces, errors, latency, tokens, cost) |
| Traces and conversations | `list_traces`, `get_trace`, `get_trace_annotations`, `list_conversations`, `get_conversation`, `get_conversation_transcript` |
| Prompts | `list_prompts`, `get_prompt`, `get_prompt_version`, `resolve_prompt`, `get_prompt_failures`, `get_prompt_evidence`, `list_organization_prompts` |
| Datasets and evaluations | `list_datasets`, `get_dataset`, `list_dataset_items`, `list_dataset_runs`, `get_dataset_run`, `list_runs` |
| Agents and alerts | `list_assistants`, `get_assistant`, `list_alerts` |

Each tool takes the same filters as the [Query API](/platform/api) (`from`, `to`, `status`, `limit`…) in a `query` field. Long answers are cut at about 60,000 characters with a note; ask for a narrower range or a smaller `limit`.

## Privacy and security

- **What Claude Code reads is sent to Anthropic by your own Claude Code session**, including prompts and replies stored in traces. Connect it only to data you are allowed to share that way. [Data protection](/platform/data-protection) masks PII in new traces before they are stored.
- Opening a trace or a conversation through Claude Code is recorded in the [audit log](/platform/data-protection) under your name, like opening it in the dashboard.
- A token works **only** on `/api/mcp`. It is not accepted by the rest of the API and cannot create other tokens.
- Treat a token like a password: anyone who has it can read what you can read until it expires or you revoke it. Tokens start with `mt_pat_`, so secret scanners can detect them.

## Troubleshooting

| Symptom | Cause |
|---|---|
| `401 Unauthorized` | The token is wrong, revoked or expired. Create a new one |
| `403`/`404` on an experiment | You do not have access to that experiment; the MCP answers like the dashboard |
| `429 Too Many Requests` | Each token allows 120 requests per minute. Wait the seconds in `Retry-After`; an administrator can raise the limit (see below) |
| Claude says a result was truncated | Ask for a shorter time range or a smaller `limit` |

### Change the rate limit

The default is 120 requests per minute per token. With Helm, set it on install or upgrade: `--set mcpRateLimitPerMinute=300`. With the Kustomize files, change the value of `MCP_RATE_LIMIT_PER_MINUTE` in `k8s/50-api.yaml` and run `make api`.
