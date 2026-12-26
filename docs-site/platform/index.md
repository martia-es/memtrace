# Platform

The MemTrace platform stores the traces your agents emit and lets you explore them.

| Piece | What it does |
|---|---|
| **OpenTelemetry Collector** | Receives OTLP, batches with a persistent queue, writes to ClickHouse |
| **ClickHouse** | Columnar store for traces, fast aggregations |
| **Query API** | Next.js. The only access point to the data; handles login and authorization |
| **PostgreSQL** | Identity store: users, organizations, experiments, roles |
| **Dashboard** | Vue 3 SPA that only talks to the query API |

## Start

<div class="mt-cards">
  <a class="mt-card" href="./getting-started"><span class="mt-card-tag">Start</span><strong>Run it locally</strong><span>Bring up the whole stack.</span></a>
  <a class="mt-card" href="./improvement-cycle"><span class="mt-card-tag">Start</span><strong>Improvement cycle</strong><span>From a bad answer to a deployed fix in 30 minutes.</span></a>
</div>

## Observe

<div class="mt-cards">
  <a class="mt-card" href="./dashboard"><span class="mt-card-tag">Observe</span><strong>Dashboard</strong><span>Conversations, traces and spans.</span></a>
  <a class="mt-card" href="./sandboxes"><span class="mt-card-tag">Observe</span><strong>Sandboxes and harnesses</strong><span>Coding agents and where they ran.</span></a>
</div>

## Evaluate

<div class="mt-cards">
  <a class="mt-card" href="./evaluation"><span class="mt-card-tag">Evaluate</span><strong>Datasets & offline evals</strong><span>Compare runs over datasets.</span></a>
  <a class="mt-card" href="./annotations"><span class="mt-card-tag">Evaluate</span><strong>Annotations & review</strong><span>Review queues and labels.</span></a>
</div>

## Improve

<div class="mt-cards">
  <a class="mt-card" href="./mem"><span class="mt-card-tag">Improve</span><strong>Mem</strong><span>Rules from recurring failures.</span></a>
  <a class="mt-card" href="./prompts"><span class="mt-card-tag">Improve</span><strong>Prompts</strong><span>Versions, playground and approvals.</span></a>
</div>

## Watch

<div class="mt-cards">
  <a class="mt-card" href="./alerts"><span class="mt-card-tag">Watch</span><strong>Alerts & budgets</strong><span>Know when something goes off.</span></a>
  <a class="mt-card" href="./incidents"><span class="mt-card-tag">Watch</span><strong>Serious incidents</strong><span>Open and follow them.</span></a>
  <a class="mt-card" href="./agent-security"><span class="mt-card-tag">Watch</span><strong>Agent security</strong><span>Detections and red team.</span></a>
  <a class="mt-card" href="./reports"><span class="mt-card-tag">Watch</span><strong>Reports</strong><span>Charts and notes, by email.</span></a>
  <a class="mt-card" href="./model-pricing"><span class="mt-card-tag">Watch</span><strong>Model pricing & quality</strong><span>What each model costs.</span></a>
</div>

## Govern

<div class="mt-cards">
  <a class="mt-card" href="./assistants"><span class="mt-card-tag">Govern</span><strong>Assistants catalog</strong><span>Environments, chat and risk.</span></a>
  <a class="mt-card" href="./access-control"><span class="mt-card-tag">Govern</span><strong>Organizations & roles</strong><span>Who can see and do what.</span></a>
  <a class="mt-card" href="./data-protection"><span class="mt-card-tag">Govern</span><strong>Data protection</strong><span>Retention, masking and audit.</span></a>
  <a class="mt-card" href="./deploy-setup"><span class="mt-card-tag">Govern</span><strong>Set up deploys</strong><span>Deploy and gate on evaluations.</span></a>
  <a class="mt-card" href="./deploy-gitlab"><span class="mt-card-tag">Govern</span><strong>Deploy with GitLab</strong><span>The same, from GitLab.</span></a>
</div>

## Operate

<div class="mt-cards">
  <a class="mt-card" href="./operations"><span class="mt-card-tag">Operate</span><strong>Operations</strong><span>Helm, backups, Kafka, monitoring.</span></a>
  <a class="mt-card" href="./api"><span class="mt-card-tag">Operate</span><strong>Query API</strong><span>The endpoints behind the dashboard.</span></a>
  <a class="mt-card" href="./mcp"><span class="mt-card-tag">Operate</span><strong>Claude Code (MCP)</strong><span>Read MemTrace from Claude Code.</span></a>
  <a class="mt-card" href="./architecture"><span class="mt-card-tag">Operate</span><strong>Architecture</strong><span>The pieces and where data lives.</span></a>
  <a class="mt-card" href="./data-model"><span class="mt-card-tag">Operate</span><strong>Data model</strong><span>Every table and why.</span></a>
  <a class="mt-card" href="./roles-and-permissions"><span class="mt-card-tag">Operate</span><strong>Roles & permissions</strong><span>The permission matrix.</span></a>
</div>
