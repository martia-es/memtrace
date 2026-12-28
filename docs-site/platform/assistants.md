# Assistants catalog

The catalog is the AI governance view of an organization: every agent (one per experiment) on a card that says what it is, who owns it, what it connects to, whether its API is alive in each environment and who may call it. It holds metadata only, never traces.

## Who sees it

| Permission | Where it comes from | What it gives |
|---|---|---|
| `governance:read` | `org_admin` or `governance` role in the organization | The **Assistants** entry in the menu, the catalog and every card |
| `governance:manage` | `org_admin` or `governance` | Edit any assistant's card, approve or block connections, decide who can call each environment |
| `assistant:manage` | `technical` role in the experiment | Maintain the card, deployments and declared connections of that one assistant |
| `deploy:run` | `technical` role in the experiment | Deploy that assistant from MemTrace (skipping the evaluation gate also needs `governance:manage`) |

The owner of an assistant cannot approve their own tools or open their own access: that is governance's decision. The `governance` role can be given from your identity provider like any other role (see [Organizations & roles](./access-control)).

## The catalog

**An experiment is an agent.** There is nothing to register: when you create an experiment, its card is already in the catalog, with you as its owner, and you can fill in its description right in the creation form. The catalog is simply the list of the organization's experiments. One card per experiment, with its overall status (the worst of its environments: an agent that is only in DEV and answers is **Healthy**; one with nothing deployed, or retired, is grey from badge to border), a box per environment (DEV, PRE, PRO by default) with the result of the last health check, the last 24 hours of checks as bars with the uptime, the names of its MCP servers, how many MCP servers, tools and agents it uses, the profile photos of the people in the experiment (technical first, then business; initials when someone has no photo), who can call the production API and how many connections wait for review. Who is shown is chosen by hand: they are the members of the experiment (Settings → experiment → Members, with the *technical* or *business* role), and the card page has a **Manage people** link for whoever can manage members. Cards with a degraded or failing environment stand out. Filter by name, description, environment or status, or show only the ones with issues. The page refreshes by itself every 30 seconds.

To add an agent, create an experiment in **Settings** (the **New agent** button of the catalog takes you there). An experiment that has no environments yet shows as *Not deployed* until you add its API.

## An assistant's card

**The page.** An assistant has a single page, with no tabs. The header says what it is, who owns it, its risk level and its people, with a **Chat** button (it opens production if you can talk to it, otherwise the first environment that allows it) and one row per environment. Next to it, a card tells you what needs someone: environments that are not healthy, alerts firing, connections waiting for approval or too many failed executions. When there is nothing, it is green and says **All in order**. Below come the key figures, *What it connects to* and *From failure to fix*. The **⋯** menu of the header has the rest: edit the details, open the traces, the repository, manage people and show the code version on every trace.

**Summary.** Below the header, a summary answers "how is this assistant doing?" without opening other screens. Everything in it covers **one period**, chosen at its top: **This month** (the default, from the 1st up to now), **7 days**, **30 days** or **90 days**. The choice is kept in the link, so you can share the view. Each figure is compared with the period before: for *This month*, the same days of last month; for the others, the span of the same length right before. Four cards give the key figures, with a bar when the figure is a percentage: **Reliability** (share of executions without errors), **Cost** (with the budget and the end-of-month forecast when the period is this month), **Answer quality** (pass rate of the latest evaluation run in the period and its change against the previous run) and **Security** (detections and blocked calls, and whether no alert is firing). Each card opens the screen where that figure lives. **Causes and recent changes** opens a side panel with two lists. **What changed, and what happened next** lists, newest first, the deployments, evaluation runs and alerts of the period, so you can see whether a problem started after a change. **Why executions fail** shows the top three causes, with their share and whether they grew since the previous period. **From failure to fix** counts the period's failed executions (an error, a low score from an evaluator or a person, or a thumbs down) and how far they got: **Failed**, **Reviewed** (a person scored them or added them to a dataset), **In a dataset** and **Fixed** (in a dataset and passing in the latest finished evaluation of every dataset that holds it). Each step includes the ones after it; click one to list its failures and open their traces. It looks at the 1,000 most recent executions of the period and says when the figures are partial. A card or a list is left out when you do not have permission to see it. No AI is involved: everything comes from the same figures as the rest of the dashboard.

**Environments.** While nothing is deployed, the section shows a short **Set up** guide with an **Add your first deployment** button. **Edit details** is in the **⋯** menu of the header. One row per environment with the last 24 hours of health checks as bars, its uptime, its latency and who can call it. Click who can call it, or **Details** in the **⋯** menu of the row, to open a side panel with the people and groups, the URLs, how it authenticates, the version and the last deploy. That menu also has **Deploy**, **Chat**, **Sync** and **Edit**. MemTrace calls `GET /health` of each environment from the server: the endpoint must be open (no credentials) and answer `2xx`. A fast `2xx` is **Up**, a slow one (over 1.5 s) is **Degraded**, anything else is **Down**, and a deployment only turns Down after two failed checks in a row. A background job runs every minute and checks the environments that are due: production every minute and the other environments every five, unless you choose another interval. **Sync** on an environment checks it immediately (at most once every 10 seconds). The history is kept for 30 days. For safety, MemTrace refuses to call private networks, loopback and cloud metadata addresses, and does not follow redirects: an environment whose `/health` lives on your internal network needs your administrator to allow private networks for the job (`HEALTH_PROBE_ALLOW_PRIVATE_NETWORKS`). MemTrace stores how an API authenticates (API key, OAuth 2.0, mutual TLS), never the secret.

The side panel of an environment lists **who can call** it: users, groups from your identity provider, or everyone in the organization. A *group* is a group name or id from your identity provider (the same one you mapped in Settings → Identity). To add a *person*, search the organization by name or email: each result shows their photo. This is documentation and synchronization: MemTrace does not enforce it, because it is not the gateway of your assistant.

**Connections.** The MCP servers, tools and agents the assistant uses, each marked as declared, seen in traces, or both. Tools and MCP servers show their calls and error rate over the range chosen in *Calls in* (the same ranges as the rest of MemTrace) (a server's numbers add up its tools); a tool's *Last seen* is not limited by that range. Each one is a card with its calls, its error rate and its status, the ones waiting for approval first; filter them by status (All, Pending, Approved, Blocked). **Approve** is on the card; block it, open its evidence trace, link it to the catalog or remove its declaration from its **⋯** menu. The **+** button declares a connection or looks for new ones. Anything seen in traces that nobody approved is flagged for review; governance approves or blocks it. MemTrace looks for tools, MCP servers and other agents in the last 7 days of traces on its own, every 10 minutes, so a new one shows up for review without anyone asking; *Find tools in traces* does the same right now. A server or another agent is detected when the SDK names it on the spans (see [MCP tools](../library/tracing#mcp-tools) and [calls to other agents](../library/tracing#calls-to-other-agents)). An agent seen this way can be linked by hand to one of the catalog when you approve it.

**Unapproved connections (drift).** Every MCP server, tool or agent that shows up in traces and nobody has approved or blocked appears in the notifications bell, one notice each, for the people who can read the assistant; it goes away as soon as governance decides. The **⋯** menu of each card (and each notice) has *Open evidence trace*, the most recent trace where the call was seen (it stops opening once your retention deletes that trace). To get it by email too, open the assistant and use *Email on new connections* in the **+** menu of the connections (needs the permission to manage the assistant; up to 10 addresses, and the organization's daily email limit applies): each new connection is emailed once, the ones already pending included. This is detection only: MemTrace does not stop any call, not even to a blocked connection.

**Talk to it.** Edit the agent and fill in **Chat endpoint**: the path of its chat (for example `/api/chat`). It is one path for the whole agent, the same in DEV, PRE and PRO; the host of each environment comes from its deployment, so the details of each environment show the final chat URL. The agent also says in which JSON keys the message goes (default `message`), the answer comes back (default `reply`, or a dotted path such as `data.answer`) and, optionally, the conversation id (for example `session_id`, in the request and in the reply). Then the header shows a **Chat** button, and every environment has **Chat** in its **⋯** menu, to open a small chat at the bottom right of MemTrace. It stays there while you move around the dashboard; minimize it, start a new conversation with ↺ or close it with ✕. Opening it on another environment starts a new conversation. MemTrace makes the call from its server (same network rules as the health checks) and does not keep the conversation. **Chat** only appears on environments whose API needs no credentials, because MemTrace does not store secrets. If the agent uses the SDK, each question is a normal trace. Optionally, fill in **Trace id field** with the key of the answer that carries the id of its trace (for example `trace_id`, from `memtrace.current_trace_id()`): then each answer in the chat gets 👍/👎 and the vote is saved on that trace, as [user feedback](/library/feedback). Pressing the other button changes your vote.

**Repository.** Edit the agent and fill in **Source repository**: the provider (GitHub, GitLab or Bitbucket), the repository URL and, optionally, the workflow that deploys it. The URL must be `https://`, without credentials, and its host must match the provider. The link is in the **⋯** menu of the assistant's page. On each deployment you can also set the **branch or tag to deploy** (for example `develop` in DEV and `main` in PRO); it shows as *Deploys from* in its details. In the same **⋯** menu of the header, **Show the code version on every trace** gives the two lines to add to your Dockerfile and CI so each trace carries the commit that produced it (see [Configuration](../library/configuration#code-version-on-every-trace)); with the repository declared, that version links to the commit in your repository, in the trace, in the traces list and in each evaluation run. 

**Deploy.** With the repository, the workflow and the branch of an environment filled in, that environment has **Deploy** in its **⋯** menu. MemTrace does not build or deploy anything: it asks GitHub Actions to run *your* workflow, and your workflow does the work. Pressing it shows the branch, the commit it points to today and whether that commit has a passing offline evaluation (see the *deploy gate* below). If it does, **Deploy** starts the workflow; the details of the environment then show the last deployment (*Deployed · 3a08213 · 5 minutes ago*) as GitHub reports it. Only one deployment per environment can be in progress.

The **gate**: a commit can only be deployed if the evaluation run from your CI on exactly that commit passed, with every boolean evaluator at its target (80% unless you set another [target for that evaluator](/platform/evaluation#evaluator-targets)). Evaluations run on a laptop with uncommitted changes do not count, and going back to a commit that was already deployed successfully does not need a new evaluation. In an emergency, a person with the governance permission can tick *Deploy anyway* and write why; the reason stays in the deployment history.

Your workflow must accept three inputs and name its run after the last one, so MemTrace can match GitHub's result with the deployment:

```yaml
on:
  workflow_dispatch:
    inputs:
      sha: { required: true }
      environment: { required: true }
      deploy_id: { required: true }
run-name: Deploy ${{ inputs.deploy_id }} to ${{ inputs.environment }}
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { ref: "${{ inputs.sha }}" }
      - run: docker build --build-arg GIT_SHA=${{ inputs.sha }} -t my-assistant .
      # …push the image and deploy it to ${{ inputs.environment }}
```

Deploying from MemTrace works with GitHub and with gitlab.com ([Deploy with GitLab](./deploy-gitlab)); Bitbucket is not supported yet. For GitHub, your administrator must set it up once (the full step-by-step guide, including the public address for local use, is [Set up deploys from MemTrace](./deploy-setup)): create a GitHub App with *Contents: read*, *Actions: write* and *Metadata: read*, install it on the repositories of your assistants and point its webhook (event *Workflow runs*) to `/api/v1/webhooks/github`. Its credentials live in the server's environment (`GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`), never in the database or the browser. Without them everything else works and **Deploy** says it is not configured.

## Risk classification

Each agent declares how risky its use case is: `minimal`, `limited` or `high` (in the spirit of the EU AI Act), plus its **intended purpose** and **known limitations**. The purpose is required for `high`. A new agent is **unclassified**, which is not the same as `minimal`: it means nobody has reviewed it yet, so it shows as a warning.

The level is declared and managed in **Settings › organization › Risk & retention**, next to the retention period of each level: the traces of an agent are kept for the period of its level ([Data protection](./data-protection#how-long-traces-are-kept)). There each agent has **Classify** or **Change level**, which opens a dialog with the level, the purpose and the limitations, and warns if the new level shortens the retention of its traces.

Everywhere else the level is read-only: a chip on each card of the catalog (**High risk**, **Minimal risk**, **Unclassified**) with a **Risk** filter and a count of the unclassified agents, and the **Risk** level in the header of the agent's page, which links to Settings.

Classifying needs the `governance:manage` permission. **Lowering** the level needs an organization admin (`org:manage`), so the people subject to the requirements of a level cannot remove them. Every change goes to the [audit log](./data-protection#the-audit-log) with the previous and the new level. The level is a declaration: it depends on the use case, not on the traces, and MemTrace does not check that it is right.

## Approved versus deployed

Someone with `governance:manage` signs, per environment, what was approved: prompt versions, models, tools, MCP servers, other agents and the evaluation that backed the decision. MemTrace then compares it with the traces of that environment (resource attribute `deployment.environment.name`) every 10 minutes, over the last 24 hours. For now this is available through the API only.

| Result | Meaning |
|---|---|
| `match` | The traces name it and it was approved |
| `differs` | The traces show something else: a finding is recorded |
| `not_observable` | The traces do not name what is needed. It is never reported as correct |

- A finding says who signed, when, what was approved, what was seen, the first trace and the hash of the record. It appears in the pending list and is emailed once to the agent's connection alert recipients.
- Going back to a prompt version or model approved before is not a finding. Tools and connections are checked against the current approval only.
- Once a day the hash of each record is recomputed. If the content changed, or a referenced prompt version or evaluation no longer exists, the record is marked `mutated` and stops counting.
- MemTrace detects and notifies. It does not block deployments.

| Endpoint | Description |
|---|---|
| `GET /experiments/{experimentId}/approved-scopes/draft?environment=` | A record pre-filled with what runs now |
| `GET, POST /experiments/{experimentId}/approved-scopes` | History; sign `{ environment, prompts, models, connections, evaluationRunId, note }` |
| `GET, POST /experiments/{experimentId}/scope-check` | Compare one environment (`?environment=`); `POST` checks all now and records findings |
| `GET /experiments/{experimentId}/scope-findings` | Findings of the agent |
| `GET /scope-findings/pending` | Findings across the experiments you can read |

## API

| Endpoint | Description |
|---|---|
| `PUT /experiments/{experimentId}/risk` | Classify the agent: `{ level, intendedPurpose, knownLimitations }`. Returns the card, whose `risk` has the level (`null` = unclassified), who classified it and when. `403` if you try to lower the level without being an organization admin |
| `GET /organizations/{organizationId}/assistants` | The catalog |
| `GET, PATCH /experiments/{experimentId}/assistant` | The card of an experiment; edit its description, owner, lifecycle or chat endpoint (`chat`: `path`, `requestField`, `responseField`, `sessionField`; `null` removes it) |
| `GET /experiments/{experimentId}/assistant/deploy-gate?sha=` | Can this commit be deployed? Answers `allowed`, and a `verdict` (`allowed`, `rollback`, `no_evaluation`, `evaluation_running`, `only_dirty_runs`, `failed`, `insufficient_runs`) with the reason and the evaluations that were checked. A commit can be deployed when its latest offline evaluation, run from the CI on that exact commit, reaches the pass-rate target of every boolean evaluator (80% unless the evaluator's score config says otherwise) and scored every item of the run: if some items failed to run (an LLM quota, a timeout), the evaluators only scored the rest and the run is rejected. Evaluations run with uncommitted changes do not count |
| `GET, POST /experiments/{experimentId}/assistant/deployments/{id}/deploy` | `GET`: the branch, the commit it points to and the gate's verdict, without deploying. `POST { bypassReason? }`: start the deployment (`202`); `409` with the gate's verdict if the commit cannot be deployed; `503` if the provider is not configured |
| `GET, PUT, DELETE /experiments/{experimentId}/assistant/ci-credential` | GitLab access token of the agent. `GET` says whether there is one, never its value; `PUT { token }` returns the webhook secret once; writing needs `governance:manage` |
| `GET /experiments/{experimentId}/assistant/deployments/{id}/deploys` | Deployment history of an environment, newest first (`limit`) |
| `GET /experiments/{experimentId}/assistant/environments` | Environments of the organization |
| `POST /experiments/{experimentId}/assistant/deployments` | Deploy in an environment |
| `PATCH, DELETE /experiments/{experimentId}/assistant/deployments/{id}` | Edit or remove a deployment |
| `GET /experiments/{experimentId}/assistant/deployments/{id}/health` | Health check history (`hours`, `limit`) |
| `POST /experiments/{experimentId}/assistant/deployments/{id}/health/check` | Check now |
| `POST /experiments/{experimentId}/assistant/deployments/{id}/chat` | Talk to the agent in that environment: `{ message, sessionId }` → `{ reply, sessionId, latencyMs }` |
| `GET, POST /experiments/{experimentId}/assistant/deployments/{id}/access` | Who can call it; add access |
| `DELETE /experiments/{experimentId}/assistant/deployments/{id}/access/{grantId}` | Remove access |
| `GET /experiments/{experimentId}/assistant/people?q=` | Find people of the organization by name or email (needs governance) |
| `GET /connections/pending` | Unapproved connections in use, across the experiments you can read |
| `GET, PUT /experiments/{experimentId}/assistant/connections/recipients` | Who is emailed about unapproved connections |
| `GET, POST /experiments/{experimentId}/assistant/connections` | Connections with usage; declare one |
| `POST /experiments/{experimentId}/assistant/connections/sync` | Register the tools, MCP servers and agents seen in traces |
| `PATCH, DELETE /experiments/{experimentId}/assistant/connections/{id}` | Approve or block; remove a declaration |
