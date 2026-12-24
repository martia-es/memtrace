# Serious incidents

The EU AI Act (art. 73) asks for serious incidents of high-risk AI systems to be reported within a deadline. MemTrace keeps the register: what happened, who owns it and how much time is left. **It does not send anything to any authority**, and it is not legal advice.

Open **Alerts & budget** in an agent and choose the **Incidents** tab. It lists the incidents of every agent you can see.

## Open an incident

- From a firing alert: **Open incident** on its row. The alert stays linked as evidence.
- By hand: **New incident**.

Set the moment you became aware of it: the deadline counts from there.

| Severity | Days to notify |
|---|---|
| To assess, or serious | 15 |
| Death | 10 |
| Widespread infringement or disruption of critical infrastructure | 2 |

For agents that are not classified as high risk the countdown is only a guide.

## Follow it

An incident is **Open**, **Investigating**, **Notified**, **Closed** or **Not serious**. Nothing is deleted, and every change is kept in its history and in the audit log. **Export report** opens a page you can print or save as PDF.

The owner and the extra recipients get an email when the incident is assigned, at half of the deadline and the day before. Governance users edit the list with **Extra recipients** (up to 10 addresses). Emails need the mail provider configured, as for [alerts](/platform/alerts).

## Who can do what

Everyone who can read an agent sees its incidents. Opening and changing them needs `incident:manage`, which the `technical`, `governance` and `org_admin` profiles have. The [MCP server](/platform/api) can list and read them with `list_incidents` and `get_incident`.
