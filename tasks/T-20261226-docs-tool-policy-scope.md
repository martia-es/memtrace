---
id: T-20261226-docs-tool-policy-scope
status: done
phase: docs
files:
  - docs-site/library/security.md
approved_by: Marta
approved_on: 2026-12-26
fingerprint: eb5e91725e49
sessions: 3e218849-cabe-4a05-aaa9-1cc5f7a9a5e6
accepted_by: Marta
accepted_on: 2026-12-26
---
# Docs: what the tool allow list covers (MCP, subagents, dashboard)

## Request
"Aclaralo y luego haz commit + push + deploy en github pages (creo que ya esta en otro repo creo)"

## Clarifications
- none: one docs file, no change of behaviour; the content to clarify was agreed in the chat.

## Target shape
New bullets under "Control the tools your agent can use" in `docs-site/library/security.md`:
- The list lives in your agent's code; it cannot be set from the dashboard.
- MCP tools: LangChain checks them by name, like any tool of the agent. OpenAI Agents SDK: servers passed in `mcp_servers` are not checked, only the function tools given to the helper.
- Subagents: a subagent exposed as a tool is checked by its name; the tools it uses inside are only checked if that subagent has its own protection.

Delivery: commit, push, merge to `main`; `.github/workflows/docs-pages.yml` deploys the site (same repo).

## Decisions
- Claims taken from `security_middleware.py` and `security_tools.py` (TypeScript adapter to be checked before writing).

## Acceptance criteria
- [x] The page states the three points above | evidence: https://martia.es/memtrace/library/security.html serves the new "cannot set or change it from the dashboard" bullet; `npm run build` and `check-md-links.py` pass
- [x] The GitHub Pages workflow succeeds | evidence: `gh run view 52007663815` → completed success

## Assumptions
- none

## Next step
Approval, then edit.

## History
