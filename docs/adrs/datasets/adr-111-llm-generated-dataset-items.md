# ADR-111: Dataset Examples Generated with the Organization's LLM

- Status: Accepted
- Date: 2026-12-24

## Context

People want to grow a dataset with examples similar to the ones they already have. Until now the server never called a language model on the user's behalf, so this adds a secret to store and a flow of dataset content to a third party. Datasets also need to say where each item came from: a real trace, a person or a model.

## Decision

- **One model per organization**, any OpenAI-compatible `chat/completions` API (URL, model, key), managed with `org:manage`. The key is sealed with AES-256-GCM (`MEMTRACE_SECRETS_KEY`), never returned by the API, and never reused when the URL changes.
- **The API calls the model** behind the `LlmClient` port, with the same SSRF protection as the agent chat (ADR-055): private addresses are refused.
- **Generating does not save.** Drafts go back to the person (`dataset:write`), and only the accepted ones are stored, as one new version.
- **Origin is derived from reserved `metadata` keys** (`promotedFrom`, `generatedFrom`) written only by the server: client payloads are stripped of them and edits keep them. No new column, so versions, copies and diffs need no change. The API exposes it as `origin` (`real`, `synthetic`, `manual`).

## Alternatives

- **A script run by the user with their own key** (like offline evals): no secret in MemTrace, but no button in the dashboard.
- **One key per deployment**: simpler, but every organization would share the bill and the provider.
- **An `origin` column**: queryable, but it duplicates what the provenance metadata already says.

## Consequences

- Selected items (which may contain personal data from traces) leave the deployment; the dialog says to whom.
- A model on a private network (e.g. local Ollama) is blocked unless private networks are allowed (`HEALTH_PROBE_ALLOW_PRIVATE_NETWORKS`).
- `synthetic` means "added through the generation flow": the person may have edited the draft before saving it.
