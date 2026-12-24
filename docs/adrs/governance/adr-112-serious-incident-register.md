# ADR-112: Serious Incident Register

Status: accepted (2026-12-24)

## Context

The EU AI Act (Regulation 2024/1689, arts. 72-73) asks providers of high-risk systems to monitor them after release and to report serious incidents within a deadline that depends on their seriousness. MemTrace already detects problems (ADR-086) and knows the risk level of each agent (ADR-102), but had no place to record that a person judged something serious, who owns it and by when it must be reported.

## Decision

- An **incident** belongs to an organization and an agent. It is opened by a person, from a firing alert or by hand; alerts never open one on their own.
- Deadlines count from the moment of awareness: 15 days (serious or not yet assessed), 10 (death), 2 (widespread or critical infrastructure). The due date is computed, not stored.
- Statuses: `open`, `investigating`, `notified`, `closed`, `dismissed` (not serious). Incidents are never deleted; every change is appended to the incident history and to the audit log (ADR-084).
- New permission `incident:manage` (`technical`, `governance`, `org_admin`). Reading needs `experiment:read` or `incident:manage` on the agent; agents out of reach answer 404.
- Public contract: REST under `/api/v1/organizations/{organizationId}/incidents` and two read-only MCP tools, `list_incidents` and `get_incident` (ADR-110).
- The alerts CronJob emails the owner and an organization-wide extra list on assignment, at half of the deadline and the day before.
- Data in PostgreSQL (`incidents`, `incident_events`, `incident_recipients`, `incident_notices`) behind `IncidentRepository`.
- MemTrace sends nothing to any authority: it produces a printable report.

## Alternatives

- **Incidents as a state of an alert.** Rejected: an incident can have no alert, and outlives the rule that fired.
- **Open them automatically from alerts.** Rejected: seriousness is a human judgement and automatic ones would be noise.
- **Store the due date.** Rejected: it would drift when the severity changes.

## Consequences

The legal deadlines are constants in the domain; if the law or its guidance changes, they change there. Deleting an agent deletes its incidents, like the rest of its data. Extra recipients are addresses without an account, so they get the incident title by email.
