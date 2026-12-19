# ADR-110: Personal Access Tokens and a Read-Only MCP Server

* **Status**: Accepted
* **Date**: 2026-12-18
* **Deciders**: MemTrace Core Team
* **Extends**: [ADR-013](adr-013-identity-postgres-and-oauth-rbac.md), [ADR-052](adr-052-permission-based-roles-and-external-identity-mapping.md)

## Context and Problem Statement

Everything MemTrace does today needs a person in the dashboard: the query API only understands the Auth.js session cookie, and the only machine credential, the agent API key ([ADR-013](adr-013-identity-postgres-and-oauth-rbac.md), piece 9), can write traces for one experiment but cannot read anything. We want a person's own AI tool (first of all their own Claude Code) to read traces, conversations, prompts, datasets and evaluations **as that person**: with their permissions, never more.

Two limits shape the design:

- Anthropic does not let a third-party product offer claude.ai login or route requests through a user's subscription. MemTrace must therefore not host or relay the person's Claude session. The person runs Claude Code on their own machine and MemTrace is only a tool server it connects to.
- The tool server is a new way in to data that contains prompts and replies, so it is a security boundary and has to reuse, not bypass, the permission checks of the dashboard.

## Decision Outcome

1. **Personal access token** (`mt_pat_…`), one per purpose, created by the person in Settings. It is a credential of a *person*, unlike the agent key, which belongs to an *experiment*.
2. **A read-only MCP server inside the API** at `POST /api/mcp` (MCP Streamable HTTP, stateless, JSON responses). Its tools are read endpoints of the existing query API.
3. **The token only works on `/api/mcp`.** It is never accepted on `/api/v1/*`, so it can never reach a write route.

| Aspect | Decision |
|---|---|
| Storage | Table `access_tokens` in PostgreSQL ([migration 060](../../../migrations/postgres/060_access_tokens.sql)): SHA-256 hash, a short prefix to recognise it in the UI, `expires_at`, `last_used_at`, `revoked_at`. The plain value is shown once, at creation |
| Lifetime | Mandatory expiry: 90 days by default, 1 to 365 allowed. Revocation is immediate (checked on every call) |
| Limits | At most 10 active tokens per person |
| Who can manage them | Only the owner, and only with a login session: a token cannot create or revoke tokens |
| Scope of data | Whatever the owner can read in the dashboard, evaluated per call. Another experiment answers `403`/`404` exactly like the dashboard |
| Writes | None. The tool catalog contains only `GET` routes. Writing from an AI tool will be a separate decision with human confirmation |
| Audit | Opening a trace or a conversation through a tool goes through the same route code, so it leaves the same `trace.view` / `conversation.view` entry under the owner. `last_used_at` records the token's activity |
| Privacy | Full content, as in the dashboard. What Claude Code reads is sent to Anthropic by the person's own session; the Settings screen and the docs say so |

### How a tool call runs

```
Claude Code ── POST /api/mcp (Authorization: Bearer mt_pat_…) ──▶ route
   route: hash the token → find the person (not revoked, not expired)
   route: run the tool inside AsyncLocalStorage { person }
   tool : import the route module of the query API and call its GET
          with a synthetic Request (same URL, same query)
   route (existing): requireUser() returns the person from the store
          → requirePermission(experiment, …) → service → store
```

The MCP never queries a store. Each tool is a row of a catalog (`adapters/inbound/mcp/tools.ts`: name, description, path template) and runs the real route handler, so permissions, tenant scope ([ADR-088](../cybersecurity/adr-088-strict-tenant-isolation-in-clickhouse.md)), validation and audit stay in one place. `requireUser()` consults the per-call store before the session cookie; that store is filled only by `/api/mcp` after validating a token, which is what keeps the token out of the rest of the API.

Results over 60,000 characters are truncated with a note that asks the model to narrow the query (`from`/`to`, `limit`), so one call cannot flood the model's context.

## Considered Alternatives

- **OAuth for MCP clients (log in with Google/Microsoft from Claude Code).** Better experience, but it needs an authorization server, dynamic client registration and token refresh on top of Auth.js, which is far more surface to secure for the first step. Personal tokens can be replaced by it later without changing the tools or the permission model (the store would simply be filled from the OAuth token instead).
- **Reuse the agent API key.** It identifies an experiment, not a person, so it cannot carry a person's permissions, and giving it read access would turn every instrumented agent into a reader of its own data store.
- **A separate MCP service that calls the API over HTTP.** More isolation, but a new deployment (Kustomize and Helm, which must match), a second place to authenticate, and an extra hop. Revisit if the MCP needs to scale independently.
- **Read from the stores directly in the MCP.** Rejected: it would duplicate the permission and tenant checks that the routes already enforce (and the architecture rule that endpoints never hold loose SQL).
- **Let the dashboard host Claude Code with each user's subscription.** Not allowed (see above); an embedded assistant would have to use API keys or linked billing. It is a later, separate decision that can reuse the same tools.

## Consequences

- A leaked token exposes everything its owner can read until it expires or is revoked. Mitigations: hash-only storage, mandatory expiry, per-person limit, instant revocation, and a one-line warning on the screen.
- The tool catalog is explicit: a new read capability is a new row, and the test suite checks that every tool maps to a `GET` handler.
- `/api/mcp` is rate limited per access token (see the update below). The rest of the API has no limit yet.
- The token format is stable (`mt_pat_` prefix), so secret scanners can be pointed at it.

## Update (2026-12-19): rate limit and read-only scope

- **Rate limit.** `/api/mcp` counts requests per access token in a one-minute window, reusing the `RateLimiter` of ADR-092, and answers `429` with `Retry-After` past the limit. Default 120 per minute (an assistant chaining tools makes tens; a runaway loop, hundreds), changed with `MCP_RATE_LIMIT_PER_MINUTE`. The count lives in memory of each replica, so with N replicas the effective limit is N times higher, like the ingest gateway. A token is the key, not the IP or the person, so a leaked or looping token does not affect the other tokens of the same person. An invalid token answers `401` before counting.
- **Scope stays read only.** Write tools with human confirmation and OAuth for MCP clients are dropped for now: the MCP only reads, with a personal token. Reopening either needs a new decision.
