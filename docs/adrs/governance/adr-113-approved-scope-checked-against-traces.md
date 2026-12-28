# ADR-113: Approved Scope Checked Against Production Traces

* **Status**: Accepted — engine and API implemented (2026-12-28); dashboard pending
* **Date**: 2026-12-28
* **Deciders**: MemTrace Core Team
* **Extends**: [ADR-053](adr-053-assistant-registry-data-model.md)
* **Related**: [ADR-064](adr-064-ci-triggered-deployments-with-evaluation-gate.md), [ADR-076](adr-076-prompt-approvals.md), [ADR-112](adr-112-serious-incident-register.md)

## Context and Problem Statement

Approvals live in one place and reality in the traces. Inside MemTrace a gated change cannot be skipped, but a manual deployment outside it is only visible in the telemetry, and nobody compares the two. A regulated team has to answer "is what runs what was approved?" without reading both by hand.

## Decision Outcome

### A signed record per agent and environment

`approved_scopes` holds what governance (`governance:manage`) signed: prompt versions, models, tools, MCP servers, peer agents, and the evaluation run used as evidence, plus who and when. It is stored as the exact canonical JSON text that was signed and its SHA-256. A record is never edited: signing again supersedes it.

The hash detects a change to the content, not an attacker who rewrites both. The signature is also written to the audit log with its hash (ADR-084), which is the second copy.

### Comparison: three outcomes

Each approved or observed entry is `match`, `differs` or `not_observable`. Spans that do not name the model, the prompt, the tool or its MCP server make the entry `not_observable`: absence of evidence is never a match. An approved tool that was not called is also `not_observable`.

- The environment of a span is its resource attribute `deployment.environment.name`; spans without it count for no environment.
- The window is the last 24 hours, never before the signature.
- A prompt version or model approved by an earlier intact record of the same environment is allowed (rollback). Tools and connections are compared with the current record only.

### Findings and notification

A difference creates one row in `scope_findings` per record, kind, subject and observed value, keeping the time of the first trace. Findings are not deleted. They show in the bell and are emailed once to the agent's connection alert recipients, under the organization's daily email cap.

### Audit

Once a day, and on demand, each record's hash is recomputed and its pointers (prompt versions, evaluation run) resolved. A failure marks it `mutated` for good, with a `mutation-after-landing` finding. A mutated record is never compared or inherited.

The periodic work runs in the existing health CronJob (ADR-053 §6).

## Alternatives considered

- **Derive the record from prompt approvals (ADR-076)**: no extra step, but it only exists for teams that use them and does not cover models or tools.
- **Accept records from external governance tools**: deferred; the same table can take them.
- **Block the deployment**: would require MemTrace to be the deployment gateway. This detects and notifies only.

## Consequences

* (+) One answer for an auditor: who approved, when, what was observed and in which trace.
* (−) Someone has to sign; without a record nothing is checked.
* (−) The result is only as complete as the instrumentation.
