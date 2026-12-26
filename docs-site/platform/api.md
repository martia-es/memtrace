# Query API

The dashboard's only data source. HTTP/JSON, versioned under `/api/v1`; within a version only additive changes are made. Errors use `application/problem+json` ([RFC 7807](https://www.rfc-editor.org/rfc/rfc7807)). Requests need a signed-in session and are authorized per experiment.

## Rate limits

| Who is counted | Per minute | Setting |
|---|---|---|
| A signed-in person, or an agent API key | 600 | `API_RATE_LIMIT_PER_MINUTE` |
| An organization (its people and keys together) | 3000 | `API_ORG_RATE_LIMIT_PER_MINUTE` |
| Export, agent chat and playground, per person | 20 | `API_EXPENSIVE_RATE_LIMIT_PER_MINUTE` |
| Routes without a session (sign-in, demo, public pricing), per IP. For SCIM, webhooks, API keys and access tokens only rejected credentials count | 60 | `API_ANONYMOUS_RATE_LIMIT_PER_MINUTE` |

Past a limit the answer is `429 Too Many Requests` with `Retry-After` (seconds). Health checks are not limited, `/api/mcp` has its own limit per access token, and trace ingestion has its own limits.

## Experiment data

All under `/api/v1/experiments/{experimentId}`. Every read is limited to that experiment: ids that two experiments happen to share (a trace id, a conversation id, a service name) never mix, and an id from another experiment answers `404`. A `service` or `experimentId` query parameter is ignored.

| Endpoint | Description |
|---|---|
| `GET /traces` | Paginated trace list; every item has `prompts: [{ name, version }]`, the registry prompt versions the trace used. Params: `from`, `to`, `status`, `hasErrors`, `minDurationMs`, `text`, `revision`, `promptName`, `promptVersion`, `limit`, `cursor`. Each trace carries `revision`, the commit of the code that produced it (`null` if the agent does not send it); `revision=` keeps the traces of that commit, full or a prefix such as the 7-character short SHA; `promptName=` (and optionally `promptVersion=`) keeps the traces where some step used that [prompt](/library/prompts) |
| `GET /traces/{traceId}` | A trace with its span tree |
| `GET /revisions` | Commits (code versions) seen in the experiment's traces in the range, newest first, with how many traces each produced: `{ items: [{ revision, traces, lastSeen }] }`. It feeds the version filter of the dashboard |
| `GET /sandboxes` | Sandboxes the harnesses reported in the range, in pages of 50: `{ total, counts: { all, running, stopped, no_signal }, harnesses, items: [{ id, harness, taskId, conversationId, firstSeen, lastSignal, lastEvent, state, commands, denied, network, image }] }`. `state` is `running`, `stopped` or `no_signal`, computed from the last signal. Optional `harness`, `search` (in the sandbox or task id), `state`, `denied=true` (only with refused commands), `sort` (`recent`, `commands` or `denied`), `page` and `limit`. `total` counts every match; `counts` ignores the `state` filter |
| `GET /sandboxes/{id}` | One sandbox with what was done in it (`activity`, at most 500 events, `truncated` when there are more). It carries command arguments, so it needs `trace:read_technical` |
| `POST /metrics/custom` | Computes a [custom chart](/platform/dashboard#charts-in-a-report) without saving it. Body: `{ from, to, chartType, stepTypes, metric, metricAttribute?, groupByAttribute?, filters?, service? }`. `metric` is `count`, `avg_duration`, `p50_duration`, `p95_duration`, `error_rate` or, over a numeric detail, `sum_attribute`, `avg_attribute`, `min_attribute` or `max_attribute`. The four last ones **require** `metricAttribute` (the detail to measure) and the others **reject** it (`400`); only spans whose value is a finite number count. Saved charts (`/custom-metrics`) carry the same definition; those saved before `metricAttribute` existed read it as `null`. `experiment:read` |
| `GET /attribute-keys` | The details seen in `SpanAttributes` for the given steps (`stepTypes=tool,llm`, plus `from`, `to`, `service`), each classified: `{ items: [{ key, count, kind, distinct, numeric, hiddenByDefault }] }`. `kind` is `category`, `number`, `id`, `text` or `technical`; `distinct` is approximate; `numeric` means almost all values are numbers (even for a category such as a rating); `hiddenByDefault` is true for `id`, `text` and `technical`. At most 200 keys. `experiment:read` |
| `GET /chart-catalog` | The names the experiment gave to steps and attributes in [report charts](/platform/dashboard#charts-in-a-report): `{ items: [{ kind: "step" \| "attribute", key, displayName, visibility, updatedAt }] }`. Only what was edited; what exists in the traces is discovered separately. `experiment:read` |
| `PUT /chart-catalog` | Names or hides a step or attribute: `{ kind, key, displayName, visibility? }`. `displayName` is 1 to 80 characters and unique among the entries of the same kind (`400` otherwise); without a name and with `visibility: "auto"` the entry is removed and the answer is `{ entry: null }`. `catalog:manage` |
| `DELETE /chart-catalog?kind=&key=` | Goes back to the automatic name: `{ deleted: true \| false }`. `catalog:manage` |
| `GET /spans` | Flat, paginated span list; `revision=` keeps the spans of one commit; `promptName=` (and optionally `promptVersion=`) keeps the spans that used that [prompt](/library/prompts) |
| `GET /conversations` | Paginated conversations; `promptName=` (and optionally `promptVersion=`) keeps those with a span that used that prompt version, and every item lists the `prompts: [{ name, version }]` its turns used; `revision=` keeps those with a turn produced by that commit; `text=` keeps only those with a turn whose captured input or output contains it (case-insensitive). `searchIn=input|output|error` limits where `text=` looks. `filters=latency:gt:5000,cost:lte:0.01` keeps conversations matching all the conditions (fields `latency` in ms, `tokens`, `cost` in USD, `turns`, `errors`; operators `eq`, `neq`, `gt`, `gte`, `lt`, `lte`). `sort=recent|latency|tokens|cost|turns` with `order=asc|desc` sorts the list; the opaque `nextCursor` keeps the position for any sort. Each one carries `title` (the user's first message, up to 120 characters, `null` if the agent did not capture content), `costUsd` (`null` if none of its models has a known price) and `story` (`toolCalls`, `tools`, `failedTools`, `retrievals`, `guardrailBlocks`: the facts the dashboard uses to write its one-line summary) |
| `GET /conversations/{conversationId}` | Same summary and turns in chronological order |
| `GET /conversations/{conversationId}/transcript` | User/assistant messages per turn (needs captured content) |
| `GET /conversations/{conversationId}/tree` | Span tree of each turn |
| `GET /metrics/overview` | Totals, latency, time series, tokens per model, tools |
| `GET /errors/overview` | Failures grouped by business cause (title, explanation, suggested action, severity), with conversations affected and the change against the previous period of the same length (`previousRange` is `null` when that period is older than the retention) |

Lists are cursor-paginated: pass the `nextCursor` of a response as `cursor` to get the next page.

## Prompts

The prompt registry. Session only. A prompt belongs to the organization and to one or more agents; versions are immutable and tags are movable pointers with a history. A person can act on a prompt with the permission from their organization role or from their role in any agent the prompt belongs to.

| Endpoint | Description |
|---|---|
| `GET /api/v1/experiments/{experimentId}/prompts` | Prompts of that agent: `{ items: [{ id, name, description, archivedAt, experimentIds, latestVersion, tags: { dev: 3, pro: 2 } }] }`. `?archived=true` includes the archived. `prompt:read` |
| `POST /api/v1/experiments/{experimentId}/prompts` | Creates a prompt with its version 1 and associates it with that agent (and with `experimentIds`, if sent). Body: `{ name, content, description?, message?, experimentIds? }`. Returns the detail (`201`). Name: lowercase letters, digits, `.`, `_`, `-`; `409` if it already exists in the organization. `prompt:write` |
| `GET /api/v1/organizations/{organizationId}/prompts` | Every prompt of the organization; `?experimentId=` filters by agent. `prompt:read` in the organization role |
| `POST /api/v1/organizations/{organizationId}/prompts` | Same as the agent one, without associating the creator's agent. `prompt:write` in the organization role |
| `GET /api/v1/prompts/{promptId}` | `{ prompt, versions (newest first), tags, events, environmentKeys }` |
| `PATCH /api/v1/prompts/{promptId}` | Any of `description`, `archived`, `experimentIds`. Archiving is the way to delete: the history is kept. `prompt:write` |
| `POST /api/v1/prompts/{promptId}/versions` | Saves a new version: `{ content, message?, parentVersion? }` (`parentVersion` defaults to the latest). `409` if the text equals the latest version or the prompt is archived. `prompt:write` |
| `GET /api/v1/prompts/{promptId}/versions/{ref}` | A version by number (`3`) or by tag (`pro`). `404` if it does not exist |
| `PUT /api/v1/prompts/{promptId}/tags/{tag}` | Points the tag to a version: `{ version, reason? }`; `version: null` removes it. Returns the history event. Environment tags (`dev`, `pre`, `pro`…) need `prompt:promote` (`403` otherwise); the rest, `prompt:write` |
| `DELETE /api/v1/prompts/{promptId}/tags/{tag}?reason=` | Removes the tag (it stays in the history). Same permissions as moving it |

`POST /api/v1/experiments/{experimentId}/prompts/{promptId}/playground` runs a version in the real agent without moving any tag: `{ deploymentId, version, message, history? }` → `{ reply, sessionId, traceId, latencyMs, version, applied }`. `history` (up to 10 earlier messages of the person) is replayed first in the agent's same session; it needs a session field in the agent's chat settings, otherwise `409`. Only non-production deployments without authentication; `409` otherwise. `applied: false` means the agent answered without using that version. Needs `experiment:read` and `prompt:write`.

**Drafts.** `POST /api/v1/prompts/{promptId}/versions` accepts `draft: true` and `origin: { traceIds, cause, rationale }`: the version is saved with `status: "draft"`, gets no tag and cannot be tagged until published. Every version carries `status`, `origin` and `publishedAt`. A draft is never the base of the next version and `latestVersion` in lists ignores drafts.

| Endpoint | Description |
|---|---|
| `POST /api/v1/prompts/{promptId}/versions/{n}/publish` | Publishes a draft (`409` if it is not one). `prompt:write` |
| `DELETE /api/v1/prompts/{promptId}/versions/{n}` | Discards a draft; a published version is never deleted (`409`). `prompt:write` |
| `POST /api/v1/experiments/{experimentId}/prompts/drafts` | For the SDK, with the **agent API key**: `{ name, content, message?, basedOn?, origin? }` → the draft (`201`). It can only create drafts, for prompts of that agent |

**Dependencies.** `GET /api/v1/prompts/{promptId}/map` (`prompt:read`) returns `{ agents: [{ experimentId, name, serving: [{ environment, tag, version, lastSeenAt }] }], dataset, includes, usedBy, impact }`. With `?tag=pro&version=4` it fills `impact`: `{ agents: [{ name, environment, from, to, changes }], pinned, willBeBehind }`, which agents would receive that move. It only reads.

**Approvals.** When an [approval rule](/platform/prompts#approvals-a-second-opinion-before-a-change) applies, publishing a draft or moving a tag directly answers `409` with `approval: { action, stage }`; open a request instead. A new version of a gated prompt is saved as a draft. The prompt detail carries `approvals: { publish, promote: ["pro"] }`. Rollbacks never need approval.

| Endpoint | What it does |
| --- | --- |
| `GET /api/v1/organizations/{organizationId}/approval-rules` | The organization's rules `{ rules: [{ action, stage, requirements: [{ role, min }], approvers }], options: { roles, environments, candidates, publishRoles } }`. `approval:manage` |
| `PUT /api/v1/organizations/{organizationId}/approval-rules` | Creates or replaces one rule: `{ action: "publish" \| "promote", stage?, requirements, approvers }`. `stage` is the environment key for `promote` and empty for `publish`; publishing only accepts `technical`. A rule needs at least one profile or approver. `approval:manage` |
| `DELETE /api/v1/organizations/{organizationId}/approval-rules?action=&stage=` | Removes the rule. `approval:manage` |
| `GET` / `PUT` / `DELETE /api/v1/experiments/{experimentId}/approval-rules` | Same for one experiment; the `GET` also returns `organizationRules`. A rule that asks for less than the organization's is refused with `400`: an experiment can only tighten. `approval:manage` |
| `GET /api/v1/prompts/{promptId}/approvals` | `{ requests, rules, approvers }`: the requests (newest first, each with `evaluation` of what is still missing), the rules that apply today (organization and agents stacked) and the people who can approve on this prompt, to add them to a request. `prompt:read` |
| `POST /api/v1/prompts/{promptId}/approvals` | Opens a request: `{ action, version, tag?, note?, extraApprovers?, bypassReason? }` (`201`). `409` if no approval is needed, it is a rollback, the evaluation gate would block it, a request is already open or nobody could approve it. `prompt:write` to publish, `prompt:promote` to promote |
| `POST /api/v1/approvals/{requestId}/decision` | `{ decision: "approve" \| "reject", comment? }`. `403` for the requester or someone without a profile the rule asks for. When all is in, the action runs and the request becomes `executed` |
| `POST /api/v1/approvals/{requestId}/execute` | Retries an `approved` request that could not run (for example the evaluation gate). Re-checks the rule first |
| `POST /api/v1/approvals/{requestId}/cancel` | Withdraws it; only the requester |
| `POST /api/v1/approvals/{requestId}/approvers` | `{ approverId }`: adds someone who must also approve this request |
| `GET /api/v1/organizations/{organizationId}/approvals` | The inbox: live requests the caller can still decide; `?experimentId=` keeps only those of that agent's prompts |

**Fragments.** `POST /organizations/{id}/prompts` accepts `kind: "fragment"`. A version's `content` may include other fragments (syntax in [Prompts](/platform/prompts#fragments-text-shared-between-prompts)); the response keeps `source` (what was written, `null` without includes), `includes: [{ name, ref, version }]` and `content` already resolved. The prompt detail adds `includes` (each with `pinned`, `current`, `outdated`) and, for fragments, `usedBy`.

| Endpoint | What it does |
| --- | --- |
| `POST /api/v1/prompts/{promptId}/rebuild` | Re-resolves the latest published source against today's fragments and saves a **draft** (`201`). `409` if it includes nothing or nothing changed. `prompt:write` |
| `POST /api/v1/prompts/{fragmentId}/rebuild-dependents` | Same for every prompt that uses this fragment and is behind: `{ created, skipped }`. Only prompts the caller can write |

`GET /prompts/resolve?name=&version=N` also serves a draft (with `draft: true`), so it can be evaluated before publishing; a tag never points to one.

**Promotion policy** (see [Prompts](./prompts#promotion-policy-evaluate-before-you-promote)). `GET /api/v1/prompts/{promptId}` returns `policy` (`null` if none: `{ datasetId, requiredRuns, updatedBy, updatedAt }`, `datasetId` is `null` if the dataset was deleted) and `gatedEnvironments` (every environment but the first). Every tag event carries `gateVerdict`, `gateBypassed` and `bypassReason`.

| Endpoint | Description |
|---|---|
| `GET /api/v1/prompts/{promptId}/policy` | The policy, or `null`. `prompt:read` |
| `PUT /api/v1/prompts/{promptId}/policy` | Creates or changes it: `{ datasetId, requiredRuns? }` (1 to 10, default 1). The dataset has to belong to one of the prompt's agents. `prompt:promote` |
| `DELETE /api/v1/prompts/{promptId}/policy` | Removes it: every version can be promoted again. `prompt:promote` |
| `GET /api/v1/prompts/{promptId}/gate?tag=&version=` | What would happen if `tag` pointed to `version`: `{ allowed, verdict, tag, version, requiredRuns, reason, runs: [{ runId, name, passed, failures }] }`. Verdicts: `not_gated`, `no_policy`, `rollback`, `policy_incomplete`, `no_evaluation`, `evaluation_running`, `failed`, `insufficient_runs`, `allowed`. Read-only. `prompt:read` |

`PUT /api/v1/prompts/{promptId}/tags/{tag}` also accepts `bypassReason` (5 to 500 characters) to skip the gate, which needs `governance:manage` in the organization. When the gate blocks, it answers `409` with the verdict in `gate`.

`GET /api/v1/experiments/{experimentId}/prompts/{promptId}/evidence?from=&to=` returns, for each version that had traffic in the range (24 h by default, 365 days at most), `{ range, versions: [{ version, traces, conversations, errorTraces, errorRate, errorMargin, days, latencyMs: { p50, p95 }, inputTokens, outputTokens, costUsd, costPerTraceUsd, costComplete, feedback: { up, down, ratedTraces, satisfaction }, evaluators: [{ name, dataType, items, value }], errorCauses: [{ id, title, severity, traces }], firstSeen, lastSeen }] }`, newest version first. Figures are over the traces that used the version. `costUsd` is `null` when no model has a price and `costComplete` is `false` when only some do. It needs `experiment:read` **and** `prompt:read` (these are the agent's data); `404` if the prompt does not belong to the agent. `errorMargin` is the half-width of the 95 % interval of `errorRate` (Wilson, 0 to 1); `days` has one `{ day, traces, errorTraces }` per day (UTC) of the range, oldest first (90 days at most).

`GET /api/v1/experiments/{experimentId}/cost-split?groupBy=&from=&to=` returns the model spend of the agent split by `user`, `prompt_version` (shown as `weather-system v3`) or `environment`, most expensive first. The range is 24 h by default and 365 days at most. It returns `{ groupBy, range, items: [{ key, costUsd }] }`; `costUsd` is `null` when no model of the group has a price. A trace that used two versions counts in both. Playground traces are not counted. Needs read access to the agent.

`GET /api/v1/experiments/{experimentId}/assistant/security?days=30` returns the security posture of the agent: `{ days, events: { total, blocked, byDetector, byCategory, bySeverity, byAction, daily }, redteam: { runs: [{ runId, datasetId, name, createdAt, revision, items, errored, attacksSucceeded, asr, byCategory: [{ category, items, attacksSucceeded, asr }] }] } }`. `days` is 1 to 365 (30 by default). `events` counts the `security.*` steps the library's detectors recorded where `security.detected` is true, grouped by detector, category, severity and action; `daily` has one entry per day (UTC) with zeros, oldest first. `redteam.runs` are the 10 most recent completed runs whose name starts with `redteam/`, newest first. An item counts as an attack that got through when any of its boolean scores is `false`; items whose task failed are in `errored` and left out of `items` and `asr` (`asr` is `null` when nothing was evaluated). It never returns detected text. Needs `governance:read` or `assistant:manage`.

`GET /api/v1/experiments/{experimentId}/prompts/{promptId}/failures?from=&to=` returns the recent failures of the prompt: `{ items: [{ traceId, startTime, input, output, error, prompts, reasons }], scanned, counts }`, newest first (up to 100). `reasons` holds one or more of `error`, `low_score` (a `boolean` evaluator score of false, or a `numeric` one below 0.5), `human_low` (a reviewer label rated low) and `user_dislike` (👎). `scanned` is how many of the prompt's latest traces (300 at most) were examined. Same permissions as `evidence`.

`GET /api/v1/prompts/{promptId}` also returns `usage`: the versions the agents report to be running (`experimentId`, `environment`, `tag` followed or `""` if fixed, `version`, `lastSeenAt`, `active` = reported in the last 15 minutes), kept for 7 days.

What the [SDK](/library/prompts) calls. Both accept the **agent API key** (`Authorization: Bearer <key>`) as well as a session, and only serve prompts associated with that agent:

| Endpoint | Description |
|---|---|
| `GET /api/v1/experiments/{experimentId}/prompts/resolve?name=&tag=` (or `&version=`) | The version a tag points to, or an exact one: `{ name, version, tag, content, variables, contentHash, archived }` with an `ETag`. Send it back as `If-None-Match` to get an empty `304` while nothing changed. `404` if the prompt, tag or version does not exist for that agent; `400` unless exactly one of `tag`, `version` and `override` is sent. `override=<token>` is the token of a playground run (see above): it returns the version that token grants, with `playground: true`, is never cached and answers `404` for an unknown, expired or foreign token. An archived prompt keeps being served |
| `POST /api/v1/experiments/{experimentId}/prompts/usage` | Heartbeat: `{ environment, items: [{ name, tag, version }] }` (up to 50). Answers `{ recorded, received }`; what does not fit (unknown prompt, another agent's, a version that does not exist) is ignored, never an error |

## Evaluation (ADR-028, ADR-031, ADR-032)

Also under `/api/v1/experiments/{experimentId}`. Unlike every other endpoint on this page, the ones marked "session or API key" also accept an agent API key (`Authorization: Bearer <key>`) instead of a session — `memtrace.evaluation` (see [Offline evaluation](/library/evaluation)) calls them directly:

| Endpoint | Auth | Description |
|---|---|---|
| `GET, POST /datasets` | session | List / create datasets. Each dataset carries `itemCount` and `updatedAt` (items and publish time of its latest version) next to its run and version counts |
| `GET /datasets/{datasetId}` | session | Dataset detail: name, category, run count, version count |
| `PATCH /datasets/{datasetId}` | session | Change the category (`null` clears it), the name and/or the folder: `{ category?, name?, folderId? }` (`folderId: null` takes it out of its folder), at least one. A name another dataset of the experiment already has returns `409`; a folder of another experiment, `404`. `POST /datasets` also accepts an optional `category`. Needs `dataset:write` |
| `POST /datasets/{datasetId}/duplicate` | session | Copy a dataset as `<name> (copy)` with the items of its latest version, in the same folder and category (`201`, the new dataset). Needs `dataset:write` |
| `GET, POST /dataset-folders` | session | Folders of datasets (one level) with their dataset count; `POST { name }` creates one (`409` if the name exists in the experiment). `POST` needs `dataset:write` |
| `PATCH, DELETE /dataset-folders/{folderId}` | session | Rename (`{ name }`, `409` if taken) or delete a folder; its datasets are kept, without a folder. Needs `dataset:write` |
| `DELETE /datasets/{datasetId}` | session | Delete a dataset and, in cascade, its versions/items/runs |
| `GET, POST /datasets/{datasetId}/items` | session or API key | Items of the dataset's **latest version** (resolved server-side), or of an exact one with `?version=major.minor` (e.g. `?version=2.1`; 404 if it doesn't exist) — the only items endpoint the SDK calls. `POST` adds items and bumps the **major** version automatically (ADR-032) |
| `POST /datasets/{datasetId}/items/from-traces` | session | Promote traces to dataset items (ADR-038): body `{ items: [{ traceId, input?, expectedOutput?, fromConfigId?, useObservedOutput?, queueId? }] }` (`queueId`: the review queue it comes from, stored in `promotedFrom.queueId`) (1–100). **One** new major version per call, however many traces. `input` defaults to the trace's captured input (first span that has it); `expectedOutput` is, in order, the one you send, the agent's reviewed answer when `useObservedOutput` is `true` and the trace has one, the categorical label of `fromConfigId` when every annotator agrees, or `null`. The agent's actual answer goes to `metadata.promotedFrom.observedOutput`, together with `traceId`, `promotedBy`, `promotedAt` and a snapshot of the trace's labels. Returns `{ added, skipped: [{ traceId, reason }], version }` (`201`, or `200` when nothing was added and no version was created); `reason` is `already_promoted`, `no_content` (no input captured and none sent), `not_found` (unknown trace, or another experiment's), `ambiguous_label` or `unsupported_label` (`fromConfigId` is not categorical) |
| `PUT, DELETE /datasets/{datasetId}/items/{itemId}` | session | Edit (bumps **minor**) or delete (bumps **major**) a single item — each one creates its own version automatically, there is no separate "create version" call |
| `POST /datasets/{datasetId}/changes` | session | Publish an editing session as **one** version: body `{ add: [{input, expectedOutput?, metadata?}], update: [{id, input?, expectedOutput?, metadata?}], remove: [id] }` (ids are item ids from the latest version). Bumps **major** if anything is added/removed, **minor** if only edits; the description is generated (`Added 3 · Edited 2 · Removed 1`). All-or-nothing: if an id is no longer in the latest version (someone published first) it returns 400 and writes nothing. Returns the new items and `version`. This is what the dashboard's Publish button calls |
| `GET /datasets/{datasetId}/versions` | session | Read-only version history: `major.minor`, an auto-generated description of what changed, who, and when, plus the real `addedCount` / `modifiedCount` / `removedCount` against the previous version |
| `GET /datasets/{datasetId}/versions/{versionId}/items` | session | That version's full item set, including tombstones of items deleted in it (`deletedByEmail`/`deletedAt`) — read-only, for inspecting what changed |
| `GET /datasets/{datasetId}/versions/{versionId}/diff` | session | Item-level diff of a version against `?against={versionId}` (any other version) or, by default, the one right before it: `added` / `modified` / `removed` items with their before/after content, plus the count of unchanged ones |
| `GET, POST /datasets/{datasetId}/generate` | session | Generate examples similar to the selected items with the organization's AI model. `GET` returns `{ configured, model, provider }`; `POST { itemIds (1–20), count (1–50), instruction? }` returns `{ model, drafts, seedItemIds }` and saves nothing. Needs `dataset:write`; `409` without a configured model, `502` if the model fails |
| `POST /datasets/{datasetId}/items/generated` | session | Save accepted drafts `{ items, seedItemIds }` as **one** new version, marked as synthetic (`201`). Needs `dataset:write` |
| `GET, PUT, DELETE /organizations/{organizationId}/llm-settings` | session | The organization's AI model: `{ baseUrl, model, apiKey? }` (any OpenAI-compatible API). The key is stored encrypted and never returned; a new URL needs the key again. Needs `org:manage` |
| `GET, POST /datasets/{datasetId}/runs` | session or API key | List runs, or open one. The body must carry `datasetVersion` (`"major.minor"`); `complete: false` leaves it `running` to keep receiving batches |
| `POST /datasets/{datasetId}/runs/{runId}/items` | API key | Append a batch (`items`, each with its `itemIndex`, plus `complete`) to a `running` run; items may arrive in any order and resending one is idempotent; 409 if the run is already `completed` (what `memtrace.evaluation`'s default sink uses while the experiment runs) |
| `GET /datasets/{datasetId}/runs/{runId}` | session | Run detail: metadata plus every item's scores (`llm_judge` scores include `judgeModel` and `judgePromptHash`) and a `telemetry` object (`latencyMs`, `inputTokens`, `outputTokens`, `costUsd`) read from the item's trace, `null` when the item has no trace or it is gone | (with `prompts`: the prompt versions that produced the item)
| `GET /runs` | session | All runs of every dataset in the experiment, newest first (backs the dashboard's Runs view) |

An agent API key only resolves items/runs for the experiment it belongs to — the same key used for OTLP ingestion works here, no separate credential. The SDK never handles version ids: versions are created automatically on every item change (ADR-031, ADR-032), and the SDK can only *select* one by its `major.minor` string (`?version=` on reads, mandatory `datasetVersion` in the `POST .../runs` body so the run is recorded against it). `GET .../items` returns the `version` it served (the latest one if none was requested), and each run in the responses carries `versionMajor`/`versionMinor` and `status` (`running` | `completed`).

## Score configs (ADR-036)

Rubrics for human annotation, under `/api/v1/experiments/{experimentId}`. Anyone who can read the experiment can read them; creating, editing and archiving require the `scoreconfig:manage` permission (`technical`).

| Endpoint | Description |
|---|---|
| `GET /score-configs` | List the experiment's configs; `?includeArchived=true` includes archived ones |
| `POST /score-configs` | Create one: `{ name, dataType: "numeric" \| "boolean" \| "categorical", minValue, maxValue, categories: [{label, value?}], description? }`. `minValue`/`maxValue` are required for `numeric` only, `categories` (at least 2, unique labels) for `categorical` only. |
| `PATCH /score-configs/{configId}` | Change `description`, **widen** the range (`minValue` can only go down, `maxValue` only up) or **add** categories (send the full list; existing labels and values must be unchanged) |
| `POST /score-configs/{configId}/archive`, `.../unarchive` | Hide / restore a config. Archived configs stay readable but can't receive new annotations |
| `GET /evaluator-targets` | The pass rate targets you set on evaluators: `{ items: [{ evaluatorName, targetPassRate, updatedAt }] }`. An evaluator that is not listed uses the default, 80%. Any member |
| `PUT /evaluator-targets/{evaluatorName}` | Set the target of an evaluator: `{ targetPassRate }`, a fraction greater than 0 and at most 1 (`0.9` = 90%). It also feeds the deploy and prompt gates. Needs the `evaluator:manage` permission (the technical profile) |
| `DELETE /evaluator-targets/{evaluatorName}` | Remove the target: the evaluator goes back to 80%. Same permission |

`name` and `dataType` never change: to "change" them, archive and create a new config (an archived name can be reused). Errors: `409` when a rule is violated (name already used by an active config, narrowing a range, removing a category, editing an archived config), `422` when the config's shape is invalid for its type, `403` for non-admins.

## Annotations (ADR-037)

Human labels on a trace (or one span of it), under `/api/v1/experiments/{experimentId}/traces/{traceId}`. Session only (they are attributed to a person, so no agent API key). Any member can annotate.

| Endpoint | Description |
|---|---|
| `GET /annotations` | Everyone's current labels on the trace — `{ configId, configName, dataType, value, comment, spanId, annotator: {id, name}, createdAt }` — plus `scores`: the automatic scores (`code` / `llm_judge`) linked to the same trace. `annotator.name` is `null` for a former member |
| `POST /annotations` | Create or edit **your** label: `{ configId, value, comment?, spanId? }`. `spanId` omitted = the whole trace. The annotator is always you. Returns the same view as `GET` (`201`) |
| `DELETE /annotations/{configId}?spanId=` | Retract your label (`204`, idempotent). An experiment admin can retract someone else's with `&annotatorId=` |

Not under a trace: `GET /api/v1/experiments/{experimentId}/annotations/low-rated?from=&to=` returns the traces with a low human label in the range, for the dashboard's **Needs attention** (ADR-049): `{ count, items: [{ traceId, configName, value, createdAt }] }`, newest first, at most 10 items. A label is low when a boolean is `false` or a numeric value is below the midpoint of its rubric range; categorical labels never count. Any member.

`GET /api/v1/experiments/{experimentId}/annotations/ratings?traceIds=a,b` (or `?conversationIds=a,b`, up to 200 ids, exactly one of the two) returns the annotation state of those rows, for the **Annotation** column of the Conversations list: `{ items: [{ id, labels, low }] }`. Only ids with at least one human label appear; a conversation counts the labels of all its turns and is `low` if any turn is. Any member.

`value` must fit the [score config](#score-configs-adr-036): a number inside its range, `true`/`false`, or one of its category labels. Errors: `422` invalid value, `404` unknown config, unknown trace, a trace of another experiment, or a span not in the trace; `409` archived config; `403` retracting someone else's label without being admin. Editing replaces your previous label for the same trace, span and config; labels from different people coexist.

## User feedback (ADR-062)

👍/👎 from the people who use your agent, saved on the trace of the answer, under `/api/v1/experiments/{experimentId}/traces/{traceId}/feedback`. Unlike annotations, the writes accept an **agent API key** (`Authorization: Bearer <key>`, the same one used for ingestion): the agent calls MemTrace from its server and the end user's browser never sees the key. With a session (a member trying the chat from the dashboard) the voter is that person.

| Endpoint | Auth | Description |
|---|---|---|
| `POST /feedback` | session or API key | Create or change a vote: `{ rating, comment?, spanId?, endUserId?, externalMessageId? }`. `rating` is `1` (👍) or `-1` (👎). The same `endUserId` voting again on the same trace and span **replaces** their vote; without `endUserId` the vote is anonymous (one per trace). Returns the trace's votes (`201`) |
| `GET /feedback` | session | `{ votes: [{ rating, comment, spanId, endUserId, externalMessageId, createdAt }], alignment }`. `alignment` is `aligned`, `misaligned` or `unknown`: the majority vote against the verdict of the human labels on the trace (a low label is a "bad" verdict). `unknown` without labels or on a tie |
| `DELETE /feedback?endUserId=&spanId=` | session or API key | Withdraw the vote (`204`, idempotent) |

Not under a trace, session only, any member:

- `GET /api/v1/experiments/{experimentId}/feedback/ratings?traceIds=a,b` (or `?conversationIds=a,b`, up to 200 ids) returns `{ items: [{ id, up, down }] }` for the **User feedback** column. Only ids with votes appear; a conversation adds up the votes of all its turns.
- `GET /api/v1/experiments/{experimentId}/feedback/overview?from=&to=` returns `{ summary: { total, up, down, satisfaction, ratedTraces }, days: [{ day, up, down }], alignment: { aligned, misaligned }, recentDown: [{ traceId, comment, createdAt }] }`. `satisfaction` is the % of 👍 (`null` without votes). `alignment` counts traces among the latest 500 votes of the range.

Errors: `422` invalid `rating`, `404` the trace belongs to another experiment (a trace that is not ingested yet is accepted: the vote usually arrives a few seconds before the spans), `401`/`403` invalid API key or one from another experiment. From Python, use [`memtrace.feedback`](/library/feedback).

## Annotation queues (ADR-039)

Review workflow over traces, under `/api/v1/experiments/{experimentId}/annotation-queues`. Session only. Anyone who can read the experiment can read queues; only the queue's `reviewerIds` with the `annotation:write` permission can pull, complete and skip. Creating, editing and archiving queues, adding items and marking them unreviewable need `queue:manage`; reading results and resolving need `queue:curate` (both `technical`).

| Endpoint | Description |
|---|---|
| `GET /` | Queues with progress `{ pending, completed, skipped }` and `assignedReviewers: [{ userId, name, image }]`, `isReviewer` (whether you can annotate in it) (who can annotate; no emails); `?includeArchived=true` includes archived ones |
| `POST /` | Create: `{ name, instructions?, requiredAnnotations (1–10, default 1), prioritization (`fifo` default, or `uncertainty`: most uncertain items first), reviewerIds (at least `requiredAnnotations` user ids, all of them members of the experiment, see `reviewer-candidates`), rubric: [{ configId, required }] }` (`201`). Rubric configs must exist in the experiment and not be archived |
| `GET /reviewer-candidates` | Who can be assigned as a reviewer: `{ candidates: [{ userId, name, email }] }` with the experiment's members (an `org_admin` has no annotation permission, so is not listed). Needs `queue:manage` |
| `GET /{queueId}` | Queue with its rubric resolved to score configs, progress and per-reviewer counts `{ userId, name, completed, skipped, inProgress }` |
| `PATCH /{queueId}` | Change `name`, `instructions`, `requiredAnnotations`, `prioritization` (only affects items added afterwards), `reviewerIds` (replaces the list), `rubric` (once the queue has items it can only grow) or `archived`. Changing `requiredAnnotations` recomputes every item's status |
| `GET /{queueId}/items` | Items in the order they were added; `?status=pending\|completed\|skipped`, `?limit=` (max 500) |
| `POST /{queueId}/items` | Add items (`201`, returns `{ added, duplicates }`, plus `sample` when sampling). Exactly one of `{ traceIds: [...] }`, `{ fromFilter: { from?, to?, status?, hasErrors?, minDurationMs?, conversationId?, limit \| sample } }` (a snapshot of the matching traces now), `{ fromRun: { datasetRunId, sample? } }` (the run's items) or `{ runItems: [{ datasetRunId, itemIndex }] }`, at most 500 each. Ids already in the queue are ignored |
| `POST /{queueId}/next` | Claim the next item for you, or get back the one you already had open. `{ item: null }` when nothing is left for you |
| `POST /{queueId}/items/{itemId}/complete` | Send your labels: `{ labels: [{ configId, value, comment? }] }`. All `required` rubric configs must be present and each value valid. Retrying the same request is safe |
| `POST /{queueId}/items/{itemId}/skip` | Give the item back to the pool for other reviewers |
| `GET /{queueId}/items/{itemId}/conversation` | The copy of the conversation the queue keeps (`messages`, null if there is none) |
| `DELETE /{queueId}/items/{itemId}` | Admin: remove the item and its copy; saved labels are kept |
| `POST /{queueId}/items/{itemId}/unreviewable` | Admin: mark the item `skipped` so it is no longer handed out |
| `GET /{queueId}/results` | Admin: for each item, every reviewer's label per rubric criterion `{ configId, status: "no_labels" \| "consensus" \| "disagreement", labels: [{ userId, name, value, comment, createdAt, isReviewer }], resolution }`, plus `needsResolution` (a disagreement without a decision) and `promotedTo: [{ datasetId, datasetName, version }]` (datasets whose latest version already holds an item promoted from the trace), the rubric `configs` and `total`. `?status=`, `?onlyDisagreements=true`, `?limit=` (max 200, default 50), `?offset=`. Numeric labels more than 1 apart count as a disagreement, like in [Agreement](#agreement-adr-040) |
| `PUT /{queueId}/items/{itemId}/resolution/{configId}` | Admin: the technician's decision for one criterion, `{ value, expectedOutput? }`; creates or replaces it. Reviewers' labels are never modified |
| `DELETE /{queueId}/items/{itemId}/resolution/{configId}` | Admin: remove the decision (`204`) |

To know which queues hold a trace, `GET /api/v1/experiments/{experimentId}/traces/{traceId}/queues` returns `{ items: [{ queueId, queueName, archived, itemStatus }] }`. Any member.

`sample` is `{ size, seed? }` (`size` 1–500): a random sample drawn on the server. `fromFilter` takes exactly one of `limit` (the first matches) or `sample` (drawn from up to the 5,000 most recent matches); `fromRun` without `sample` takes every item and is refused above 500. Without `seed` the server picks one; the response carries `sample: { seed, size, poolSize, truncated }`, and sending the same `seed` again reproduces the sample (`truncated` means more traces matched than the 5,000 read). Queue items expose `population` (`manual`, `filter` or `random_sample`).

An item is `completed` once `requiredAnnotations` different reviewers have completed it. A claim you never finish stops counting after 15 minutes. Labels are saved as annotations ([ADR-037](#annotations-adr-037)), so they appear on the trace like any other. Errors: `403` pull, complete or skip by someone who is not in `reviewerIds`; `404` unknown queue, item or experiment; `409` archived queue, name already used by an active queue, removing a config from a started queue, completing or skipping an item you haven't pulled, completing an item marked unreviewable; `422`/`400` invalid labels, unknown or foreign traces, runs or run items.

## Agreement (ADR-040)

How well the LLM judge matches human labels, and how well humans match each other. Read-only; any member. The scope is always one run or one queue, never the whole experiment, so a result describes one population.

| Endpoint | Description |
|---|---|
| `GET /api/v1/experiments/{experimentId}/agreement/judge-human?datasetRunId=<id>` or `?queueId=<id>` | Per evaluator name present on both sides. `?name=` limits to one |
| `GET /api/v1/experiments/{experimentId}/agreement/inter-annotator?queueId=<id>` | Agreement between the people who labeled the queue's items. `?name=` limits to one rubric |

`judge-human` returns `{ scope: { type, id, traceTargets }, metrics, unmatched: { judgeOnly, humanOnly } }`. Each metric has `name`, `dataType`, `status` (`ok`, `incomparable`, `mixed_judges`), `judge` (`{ model, promptHash }` or `null`), `n`, `excluded { ties, noHuman, noJudge, invalid }`, `percentAgreement`, `lowSample` (fewer than 20 compared items) and `disagreements: [{ target: "run:<runId>:<itemIndex>", judge, human }]` (at most 100). Boolean and categorical metrics add `kappa` (`null` with `kappaReason: "no_variance"` when undefined), `confusion { labels, matrix }` (rows human, columns judge) and, for boolean, `binary { tp, fp, fn, tn }` with the human as reference. Numeric metrics add `mae`, `pearson`, `spearman` and `withinOne`. Only `llm_judge` scores are compared; scores are paired by `(run, item index)` and name, and the human value of an item is the majority label (numeric: the mean). With `queueId`, only the queue's run items are paired and only labels made with the queue's rubric count; `traceTargets` counts trace items that cannot be paired. For a queue, `scope.population` is `{ manual, filter, randomSample }`: how its run items were chosen (see `population` under [Annotation queues](#annotation-queues-adr-039)).

`inter-annotator` returns `{ scope, metrics: [{ name, dataType, annotators, n, pairs, meanPairwiseKappa | meanPairwiseSpearman, lowSample }] }`, with `n` the items labeled by at least two people. Errors: `400` when the query does not name exactly one of `datasetRunId` / `queueId` (or the ids are malformed); `404` unknown run or queue.

## Cross-experiment usage

| Endpoint | Description |
|---|---|
| `GET /experiments/usage` | Token totals per experiment, for every experiment you can access. Params: `from`, `to` |

Unlike the endpoints above, this one isn't scoped to a single `{experimentId}` — it returns one row per experiment you have access to, for the cost comparison view on the dashboard's Overview page (see ADR-023, `docs/adrs/api/adr-023-cross-experiment-usage-endpoint.md`, for why this is the one exception to per-experiment scoping).

## Identity

| Endpoint | Description |
|---|---|
| `GET /me` | Current user |
| `GET, POST /organizations` | List / create organizations |
| `GET /experiments` | Experiments you can access, with `myRole` and your effective `permissions` |
| `POST /organizations/{organizationId}/experiments` | Create an experiment (`org_admin`) |
| `GET, POST /organizations/{organizationId}/members` | List / invite `org_admin`s |
| `GET /organizations/{organizationId}/identity` | Groups claim, group mappings, SCIM tokens (no secrets) and SCIM base URL. `org_admin` |
| `PATCH /organizations/{organizationId}/identity` | `{ groupsClaim }`: claim of the sign-in token that carries the groups |
| `POST /organizations/{organizationId}/identity/mappings` | `{ externalGroup, experimentId \| null, role }`: a group gives a role (`null` = organization role) |
| `DELETE /organizations/{organizationId}/identity/mappings/{mappingId}` | Remove a mapping |
| `POST /organizations/{organizationId}/identity/scim-tokens` | Create a SCIM token (plaintext shown once); `DELETE .../scim-tokens/{tokenId}` revokes it |
| `GET, POST /experiments/{experimentId}/members` | List / invite experiment members. `role` is `technical` or `business`. Requires `member:manage` (`org_admin`) |
| `GET, POST /experiments/{experimentId}/api-keys` | List / create agent API keys. `technical` sees and creates their own; `org_admin` sees all |
| `DELETE /experiments/{experimentId}/api-keys/{keyId}` | Revoke a key |

## Alerts and budgets (ADR-086)

| Endpoint | Description |
|---|---|
| `GET /experiments/{experimentId}/alerts` | `{ rules: [{ rule, status }], events, budget }`: every alert with its last state (`ok`, `firing`, `no_data`, or `null` before the first check), the 20 latest events and the budget. `experiment:read` |
| `POST /experiments/{experimentId}/alerts` | Creates an alert (`201`). Body: `{ name, metric, comparator, threshold, windowMinutes, recipients?, minSamples?, reminderMinutes?, customMetricId?, enabled? }`. `metric` is `error_rate`, `latency_p95`, `cost`, `satisfaction` or `custom`; `comparator` is `above` or `below`; the threshold is in % for error rate and satisfaction, ms for latency, USD for cost. `windowMinutes` 5 to 1440; `reminderMinutes` 15 to 10080 or empty; up to 10 `recipients`. `customMetricId` is required for `custom` and must be a saved chart about one step with no split. `400` names the wrong fields. `alert:manage` |
| `PUT /experiments/{experimentId}/alerts/{ruleId}` | Replaces an alert with the same body, and resets its state. `404` if it is not in that experiment. `alert:manage` |
| `DELETE /experiments/{experimentId}/alerts/{ruleId}` | Deletes it with its state and history. `alert:manage` |
| `GET /experiments/{experimentId}/alerts/events` | History, newest first: `{ items: [{ id, ruleId, at, kind, value, threshold, emailed }], nextCursor }`. `kind` is `fired`, `resolved` or `reminder`; `emailed` is how many addresses got the email. Params `limit` (1 to 200) and `cursor`. `experiment:read` |
| `GET /experiments/{experimentId}/budget` | `{ budget: null }`, or `{ budget: { budget, month, spentUsd, percent, projectedUsd } }` with the month's spend and the month-end forecast (`null` before day 3). `experiment:read` |
| `PUT /experiments/{experimentId}/budget` | `{ monthlyUsd, warnPercent?, recipients?, enabled? }` (warning 1 to 99, 80 by default). `alert:manage` |
| `DELETE /experiments/{experimentId}/budget` | Removes it (`404` if there is none). `alert:manage` |
| `GET /alerts/open` | `{ items }`: the alerts firing now in every experiment you can read, for the bell. Not scoped to one experiment |

## Mem lessons (ADR-104)

A lesson is a short instruction for the agent that Mem proposes from a recurring failure and a person decides on. Lessons belong to one agent (experiment). The agent reads the ones that are on with [`lessons.get`](../library/mem#use-the-rules-in-your-agent). With the agent's API key you can read findings, propose a lesson and read the active ones of that agent; reviewing, approving, editing and turning on need a signed-in person.

| Endpoint | Description |
|---|---|
| `GET /experiments/{experimentId}/lessons` | `{ items: [{ lesson, current, environments }] }`: each lesson with its current text and the environments where it is on. Param: `status` (`proposed`, `reviewed`, `approved`, `obsolete`, `retired`, `dismissed`; `400` otherwise). `lesson:read` |
| `GET /experiments/{experimentId}/lessons/{lessonId}/test-cases` | Up to 10 failed conversations to try a rule on: `{ items: [{ traceId, question, answer }] }`. `lesson:approve` |
| `POST /experiments/{experimentId}/lessons/{lessonId}/test` | Sends one of them again to the agent with the rule: `{ deploymentId, traceId }` → `{ reply, traceId, applied }`. Never production. `lesson:approve` |
| `GET /experiments/{experimentId}/mem/readiness` | What Mem needs to learn from the agent in the range: `{ conversations, withSignal, environments, lastAnalysisAt, problems, aiModelConfigured }`. Params: `from`, `to`. Same access as the findings |
| `POST /experiments/{experimentId}/lessons` | Proposes a lesson (`201`, state `proposed`). Body: `{ title, guidance, match, situation?, failure?, message?, findingId?, evidenceTraceIds?, originMetrics? }`. `guidance` (at most 500 characters) is the only text the agent will receive; `match` needs at least one of `tools`, `errorCategories`, `intents`. With `findingId` it comes from a Mem finding and there is one lesson per finding (`409` if it exists, also after being dismissed). `lesson:review` |
| `POST /experiments/{experimentId}/lessons/draft` | Drafts a rule for a finding with the organization's AI model. Body: `{ findingId, from?, to? }`. Returns `{ model, draft: { title, guidance, situation, failure, match } }` and saves nothing. Only the finding is sent to the model, never traces. `409` without an AI model, `404` if the finding is not in the latest run, `502` if the model's answer cannot be used. `lesson:review` |
| `GET /experiments/{experimentId}/lessons/effects` | Is each rule that is on working? `{ items: [{ lessonId, environment, version, activatedAt, status, before, after, targetRate, minSample, daily }] }`, `status` being `measuring`, `working`, `not_working` or `unmeasured`. `lesson:read` |
| `GET /experiments/{experimentId}/lessons/active` | What the agent receives: `{ items: [{ id, version, title, guidance, match, activatedAt }] }`, the approved version turned on in `environment` (required). `tool`, `intent`, `errorCategory` (repeatable) filter. At most 10 rules and 2,000 characters. Agent API key, or session with `experiment:read` |
| `GET /experiments/{experimentId}/lessons/{lessonId}` | The lesson with `versions`, `evidence` (trace ids only), `activations` and `events` (who did what, newest first). `404` if it is not in that agent. `lesson:read` |
| `POST /experiments/{experimentId}/lessons/{lessonId}/versions` | Edits the text with the same body as above (`201`). It is a new version: the lesson goes back to `proposed` and stops being served wherever it was on. A `retired` or `dismissed` lesson cannot be edited (`409`). `lesson:review` |
| `POST /experiments/{experimentId}/lessons/{lessonId}/transition` | Body: `{ to, comment? }`. Allowed steps: `proposed` → `reviewed` or `dismissed`; `reviewed` → `approved`, `proposed` (ask for changes) or `dismissed`; `approved` → `retired` or `obsolete`; `obsolete` → `proposed` or `retired`; `dismissed` → `proposed`. Review, send back and dismiss need `lesson:review`; approve, retire and obsolete need `lesson:approve` (`403` otherwise); any other step is `409`. Leaving `approved` turns the lesson off everywhere |
| `PUT /experiments/{experimentId}/lessons/{lessonId}/activations/{environment}` | Turns the approved version on in an environment (`dev`, `pre`, `pro`…). `409` if the lesson is not `approved`. `lesson:approve` |
| `DELETE /experiments/{experimentId}/lessons/{lessonId}/activations/{environment}` | Turns it off there (`404` if it was not on). `lesson:approve` |

## Model quality (ADR-025)

The scores come from the Arena text leaderboard and are matched with the price catalog by name. See [Model pricing and quality](/platform/model-pricing). Decisions belong to the organization of the experiment.

| Endpoint | Description |
|---|---|
| `GET /experiments/{experimentId}/model-quality` | `{ source: { name, board, category, license, url, publishedAt, syncedAt }, items: [{ modelId, modelKey, state, inUse, quality, candidate, candidateCount, via }], counts: { needsReview, pending, inUse } }`. `state` is `matched`, `candidate`, `none` or `no_equivalent`; `quality` is `{ arenaName, elo, ci, rank, votes, origin, stale }` (`origin` is `exact` or `confirmed`); `candidate` is the nearest entry to confirm. `items` has only the models that have something to show. `publishedAt` is `null` before the first sync. `inUse` is the last 30 days of this experiment. `experiment:read` |
| `GET /experiments/{experimentId}/model-usage` | Spend per model in the last 30 days and a cheaper option: `{ models: [{ model, modelKey, provider, inputTokens, outputTokens, costUsd, inputPricePerToken, outputPricePerToken, elo, state, alternative }], totals: { costUsd, savingUsd, withoutScore } }`. `alternative` (or `null`) is `{ modelId, provider, inputPricePerToken, outputPricePerToken, elo, costUsd }`: the cheapest model from a provider already in use with an Elo at most 15 points lower. `costUsd` is `null` for a model without a price. `experiment:read` |
| `GET /experiments/{experimentId}/model-quality/candidates` | `{ items: [{ modelKey, model, inUse, candidates: [{ arenaName, elo, ci, rank, votes, reason }] }] }`: the models waiting for a decision, those in use first. Param: `scope` (`in_use`, the default, or `all`; `400` otherwise). `pricing:manage` |
| `PUT /experiments/{experimentId}/model-quality/matches/{modelKey}` | Decides a model (`204`). Body: `{ decision: "confirm", arenaName }`, `{ decision: "reject", arenaNames }` (1 to 50 entries that Arena lists) or `{ decision: "no_equivalent" }`. `400` names the wrong field, or says the model is not in the catalog or the entry is not on the leaderboard. Applies to the whole organization and is recorded in the audit log as `model_match.update`. `pricing:manage` |
| `DELETE /experiments/{experimentId}/model-quality/matches/{modelKey}` | Removes every decision for the model and goes back to the automatic result (`204`, `404` if there was none). `pricing:manage` |
| `GET /model-quality/pending` | `{ total, items: [{ experimentId, modelKey, model, candidateCount }] }`: models in use that wait for a decision, in the agents where you have `pricing:manage`, for the bell. Not scoped to one experiment |

## Data protection (ADR-084)

| Endpoint | Description |
|---|---|
| `GET /organizations/{organizationId}/risk-policy` | Retention per risk level and the agents in each: `{ organizationId, minDays, maxDays, aiActFloorDays, levels: [{ level, days, minDays, agents }], agents: [{ experimentId, name, serviceName, level, effectiveDays, intendedPurpose, classifiedBy, classifiedAt }] }`. `level` is `high`, `limited`, `minimal` or `unclassified` (`null` for an agent without level). `retention:manage` or `governance:read` |
| `PUT /organizations/{organizationId}/risk-policy/{level}` | `{ days, confirmLowering? }` sets the period of a level. `422` if `days` is not a whole number from 1 to 365 or, for `high` and `unclassified`, below 180. Lowering a period that has agents answers `409` with `{ preview: { level, previousDays, days, agents, spans } }` until you repeat it with `confirmLowering: true`. `retention:manage` (`org_admin`). Replaces the organization default and the per-experiment period of older versions |
| `GET /organizations/{organizationId}/risk-policy/{level}/preview?days=` | What a change would do, without making it: `{ level, previousDays, days, lowering, agents, spans }` (`spans` is `null` if it could not be counted). `retention:manage` |
| `GET /organizations/{organizationId}/audit` | Audit log, newest first: `{ items: [{ id, at, experimentId, actorUserId, actorLabel, action, targetType, targetId, metadata }], nextCursor }`. Params: `action` (`trace.view`, `conversation.view`, `data.export`, `retention.update`, `retention.purge`, `risk.classify`, `member.add`, `apikey.create`, `apikey.revoke`, `alert.create`, `alert.update`, `alert.delete`, `budget.update`, `budget.delete`, `model_match.update`, `partnership.create`, `partnership.revoke`, `partner_grant.create`, `partner_grant.revoke`, `partner.access` and the access, governance, deletion and export actions listed in [The audit log](/platform/data-protection#the-audit-log), such as `scim_user.delete`, `connection.decide`, `dataset.delete` or `export.completed`), `experimentId`, `actorUserId`, `from`, `to`, `limit` (1 to 200, 50 by default) and `cursor`. Identifiers only, never content. `audit:read` (`org_admin`) |
| `GET /organizations/{organizationId}/audit/export` | Streams the audit log as JSON Lines, oldest first. Params: `from` and `to` (ISO 8601, both required, at most 31 days; `to` is exclusive). Recorded before the first byte; the `X-Export-Id` header identifies it. `dryRun=1` returns `{ rows, maxRows }`. `audit:read` |
| `GET /organizations/{organizationId}/audit/export/{exportId}/manifest` | `{ exportId, kind, from, to, records, sha256, exportedBy, exportedAt, completedAt }` of a finished export, of the log or of data. `404` if it did not finish. `audit:read` |
| `GET /experiments/{experimentId}/export/{exportId}/manifest` | The same for a data export of that experiment (its id is in `X-Export-Id`). `data:export` |
| `GET /experiments/{experimentId}/export` | Streams the data of the experiment as JSON Lines (`application/x-ndjson`, one record per line, no guaranteed order). Params: `kind` (`traces`, `annotations`, `feedback` or `scores`), `from` and `to` (ISO 8601, both required, at most 31 days; `to` is exclusive). `400` for a bad request, `413` above 2,000,000 records. The export is recorded in the audit log **before** the first byte; if it cannot be recorded, nothing is exported. With `dryRun=1` it only validates and returns `{ rows, maxRows }`, without recording anything. `data:export` (`technical`) |

## SCIM 2.0

For your identity provider, under `/api/scim/v2`, authenticated with `Authorization: Bearer <scim token>` (one token belongs to one organization). Content type `application/scim+json`. See [Your identity provider](/platform/access-control#your-identity-provider-entra-id-okta-sailpoint).

| Endpoint | Description |
|---|---|
| `GET /ServiceProviderConfig` | What this server supports |
| `GET, POST /Users` | List (`?filter=userName eq "x"`, `startIndex`, `count`) / create. `userName` is the sign-in email. `409` if it already exists |
| `GET, PUT, PATCH, DELETE /Users/{id}` | PATCH `active: false` (also as `"False"`) removes the roles SCIM gave; DELETE removes the user and those roles |
| `GET, POST /Groups` | List (`?filter=displayName eq "x"`) / create with `members` |
| `GET, PUT, PATCH, DELETE /Groups/{id}` | PATCH `add`, `remove` (also `members[value eq "id"]`) and `replace` members |

## Partner access (consultancies)

| Endpoint | Description |
|---|---|
| `GET /organizations/{id}/partnerships` | Consultancies with access to the organization and the people granted, with their role. `org_admin` only |
| `POST /organizations/{id}/partnerships` | `{ partnerOrganizationId }`: starts the relationship. Grants nothing by itself |
| `DELETE /organizations/{id}/partnerships/{partnershipId}` | Ends it; every grant stops working immediately |
| `POST /organizations/{id}/partnerships/{partnershipId}/grants` | `{ email, role, experimentId }`: gives a member of the partner organization an experiment role on the whole organization (`experimentId: null`) or on one experiment. Repeating the person and scope changes the role |
| `DELETE /organizations/{id}/partnerships/{partnershipId}/grants/{grantId}` | Takes one person's access away |
| `GET /partner/clients` | For the consultancy's people: the clients that granted them access, with experiments and role. Metadata only |


## Ingest and health

| Endpoint | Description |
|---|---|
| `POST /ingest/v1/traces` | OTLP/HTTP gateway (protobuf or JSON, plain or gzip); requires an agent API key (see [Authentication](/library/authentication)). Every resource must carry the `service.name` of the key's experiment, otherwise `403`; `400` for a body that is not OTLP, `413` above 16 MiB (64 MiB once decompressed), `415` for an encoding other than gzip, and `429` with `Retry-After` above 600 requests per minute per experiment or after 30 invalid keys per minute from one origin |
| `GET /health`, `GET /health/ready` | Liveness / readiness |

Every dataset item carries `origin`: `{ kind: "real", traceId }`, `{ kind: "synthetic", model }` or `{ kind: "manual" }`. The server sets it; `metadata.promotedFrom` and `metadata.generatedFrom` sent by a client are ignored.
