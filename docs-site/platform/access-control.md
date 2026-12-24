# Organizations & roles

MemTrace is multi-tenant. An **organization** contains any number of **experiments**; an experiment is the traces and dashboard of one agent.

## Where to manage it

Everything on this page is in **Settings**, at the bottom of the sidebar. It opens as a window over the page you are on, with the sections grouped on the left and the selected one on the right. The selector at the top chooses what you are configuring: an **organization** (Experiments, Members, Approvals, Risk & retention, Data protection, Partners, Identity, Appearance) or one of its **experiments** (Connect, API keys, Members, Score configs, Approvals, Export). The same selector has **New organization**, **Clients** and **All members**. The window's address keeps the section you are in (`?settings=…`), so you can send a link to it; the cross mark closes it and leaves you where you were.

## Roles

| Role | Level | Can |
|---|---|---|
| `org_admin` | Organization | Creates experiments, invites people (as `org_admin` or into an experiment with a role), sees and revokes every API key, sets how long traces are kept and reads the audit log (see [Data protection](/platform/data-protection)). **Does not read traces or the dashboard**: to work in an experiment they also need a `technical` or `business` role there. The person who creates an experiment is added to it as `technical` |
| `technical` | Experiment | The whole dashboard, including the technical trace, plus everything that shapes the review: create [queues](/platform/annotations#review-queues), manage rubrics (score configs), see every reviewer's answers, settle disagreements, build datasets, and create their own API key |
| `business` | Experiment | The whole dashboard read-only (metrics, costs, automatic evaluations) with conversations shown as a chat, never the span-level technical trace. Annotates traces and reviews the queues they are assigned to |

What each role can do is a set of **permissions** stored as data, not hard-coded, so other roles can be added later. See [Roles & permissions](./roles-and-permissions) for the full matrix and a simulator.

Your effective permissions in an experiment are the union of your organization role and your experiment role.

## Getting started

1. Sign in with Google, Microsoft or your own [OIDC provider](#who-can-sign-in). There are no passwords; the first login creates your account.
2. Any signed-in user can create an organization and becomes its first `org_admin`.
3. An `org_admin` creates experiments inside it.

## Inviting people

Invite by email, even if the person has never signed in. If they already have an account the role applies immediately (`201`); otherwise the invitation is pending (`202`), an email is sent, and the role applies on their first login.

```bash
# As org_admin of an organization
curl -X POST $API/api/v1/organizations/{organizationId}/members \
  -H "Content-Type: application/json" \
  -d '{"email": "new.person@company.com"}'

# As org_admin, into an experiment (role: technical or business)
curl -X POST $API/api/v1/experiments/{experimentId}/members \
  -H "Content-Type: application/json" \
  -d '{"email": "new.person@company.com", "role": "business"}'
```

## Who can sign in

By default anyone with a Google account (or an account in your Microsoft tenant) can sign in and create their own organization. On your own installation, restrict it:

```bash
AUTH_ALLOWED_DOMAINS=company.com,subsidiary.com
```

With the list set, only those exact domains get in, plus people from outside who were let in by an organization that has an `org_admin` from one of them: an invitation, a role given by hand, partner access or SCIM. Emails the provider marks as unverified are rejected. The check runs at sign-in, so sessions already open last until they expire.

To sign in with Okta, Keycloak or any other OpenID Connect provider, register an application with the redirect URI `https://<your-host>/api/auth/callback/oidc` and set:

```bash
OIDC_ISSUER=https://sso.company.com/realms/main
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_NAME=Company SSO   # text of the button
```

LDAP and SAML are not supported directly: connect them to a broker such as Keycloak and point MemTrace at the broker. To map groups, the provider must include them in the ID token. An email already used with Google or Microsoft cannot switch to this provider.

## Your identity provider (Entra ID, Okta, SailPoint)

If your company manages who-can-do-what in its identity provider, MemTrace can follow it instead of you inviting people one by one. An `org_admin` configures it in **Settings → your organization → Identity**. The screen has two tabs: **Group roles** and **Automatic sync (SCIM)**. Two ways, which can be used together:

- **Group roles.** Use the groups you already have in your provider; you do not create groups in MemTrace. For each mapping, paste the group's ID (in Microsoft Entra ID it is the group's **Object ID**: Entra admin center → Groups → the group → Overview), choose where it applies and which role it gives: `technical` or `business` in one experiment, or `org_admin` for the whole organization. The form describes each role and previews the result before you add it. At each sign-in MemTrace reads the token's groups and adds or removes those roles. Entra ID sends the Object ID, not the group name; Okta sends the name. The token claim is `groups` by default; under *Advanced* on that tab, change it to `roles` if you use Entra app roles.
- **SCIM provisioning (optional).** Without it, role changes apply at each person's next sign-in. To make them immediate, create a token, then give your provider the base URL shown on that tab (`https://<your-host>/api/scim/v2`) and the token. The provider creates and deactivates people and pushes group membership. A deactivated person loses the roles they got from groups **at once**, without waiting for their next sign-in. The tab warns you if the base URL is local or not HTTPS, because your provider cannot reach it. The SCIM `userName` must be the email the person signs in with; a person who has not signed in yet gets their roles on first sign-in.

Rules that keep this safe:

- Roles you assign by hand are never changed or removed by the provider. Members whose role comes from the provider show an **IdP** badge.
- If a sign-in token carries no groups at all (for example Google, or Entra when a person is in too many groups), nobody's access changes. A token with an *empty* list does remove the roles that came from groups.
- If two groups give different roles in the same experiment, the one with more permissions wins.
- The last `org_admin` of an organization is never removed by the provider.
- There is one set of sign-in providers per installation; a different provider per organization is not available yet.

## Working with a consultancy (partner access)

If a consultancy manages your agents, give it its **own organization** and keep yours separate: nothing is shared by default, and being staff of the consultancy gives access to nothing.

In the dashboard, an `org_admin` does all of this in **Settings › your organization › Partners**, and the consultancy's people find their clients (and the organization id to hand over) under **Clients**, in the selector at the top of Settings. The same steps through the API:

1. The consultancy gives you the id of its organization. As `org_admin` of your organization, `POST /api/v1/organizations/{yourOrg}/partnerships` with `{ "partnerOrganizationId": "…" }`. This alone grants nothing.
2. Name each person: `POST …/partnerships/{partnershipId}/grants` with `{ "email": "ana@consulting.com", "role": "business", "experimentId": null }`. The person must belong to the consultancy's organization. `experimentId: null` means every experiment of your organization, including future ones; an id limits it to that experiment. The role is an experiment role (`technical`, `business`…), never an administrator role. A partner can work with your traces, prompts and datasets, but **can never export your data**: `data:export` is removed from every role granted through a partnership, even `technical`.
3. Remove one person with `DELETE …/grants/{grantId}` or end the whole relationship with `DELETE …/partnerships/{partnershipId}`. It takes effect on the next request.

If the consultancy removes someone from its organization, that person loses access to all its clients at once, and adding them back does not restore it: you grant it again. People at the consultancy see the clients that granted them access with `GET /api/v1/partner/clients` (names and roles only, never trace data).

## Audit log

Security-relevant actions go to the [audit log](/platform/data-protection#the-audit-log): partner relationships and grants being created or revoked, and every time someone who only has access through a consultancy grant opens one of your experiments (`partner.access`, at most once per person and experiment every five minutes). As an `org_admin`, read it in **Settings › your organization › Data protection › Audit log** or with `GET /api/v1/organizations/{id}/audit`.

## Data isolation between experiments

Each experiment is its own tenant. Its traces, conversations, scores, annotations, votes and prompt evidence are stored under the experiment's id and every read is limited to it, so two organizations that use the same `service.name` (or the same trace or conversation ids) cannot see each other's data. `GET /api/v1/services` now requires a session and lists only the services of experiments you can read.

If you upgrade an installation that already holds data, run the `backfill-experiment-id` Job once (locally: `kubectl -n memtrace delete job backfill-experiment-id --ignore-not-found && kubectl apply -k .`): it assigns the earlier rows to their experiment. When two organizations shared a service name, those earlier rows cannot be attributed, so they stay hidden until you decide who owns them (the job's log lists them).

## Network and database access

Traces reach ClickHouse only through the ingest service (`ingest`, its own deployment, separate from the query API): the OpenTelemetry Collector accepts OTLP over HTTP only, and only from it (a shared token, plus a default-deny `NetworkPolicy` set in `k8s/05-network-policies.yaml`). Sending traces straight to the collector, or over gRPC, is no longer possible, so point your agents at `/api/v1/ingest` with an API key.

The platform connects to ClickHouse with separate users: the API reads with a read-only user, evaluation data is written by an insert-only user, and the collector can only write traces. `make netpol-check` tells you whether your cluster's network plugin actually enforces the policies (kind's default one may not).

## Agent API keys

Agents authenticate with an API key tied to one experiment, not with a user account. A `technical` profile creates their own keys, and an `org_admin` sees and revokes all of them, in **Settings → your experiment → API keys** (the **Connect** section walks through the setup), or with `POST /api/v1/experiments/{experimentId}/api-keys`.

- Keys look like `mtk_Ab3xY9...`. The plaintext is shown **once**; only its hash is stored.
- A key works for OTLP ingestion and for the evaluation endpoints of its own experiment. It does not reach any other experiment.
- An invalid or revoked key is rejected with `401`. Revoke a key with `DELETE /api/v1/experiments/{experimentId}/api-keys/{keyId}`. The ingest service remembers a valid key for 30 seconds, so a revoked key can keep sending traces for up to that long. If the identity database is unreachable it keeps accepting keys it validated in the last 10 minutes and answers `503` (which OTLP exporters retry) to the rest.
- The ingest gateway checks that the key is valid **and** that every trace carries the `service.name` of the key's experiment: a request with another name, or with none, is refused with `403` and the message says which name to use. Once accepted, the gateway **assigns the tenant of every trace**: it sets `service.name` and `memtrace.experiment_id` from the key's experiment, discarding anything the agent declared, so a trace can never be written into another experiment.

How the SDK sends the key is in [Authentication](/library/authentication).
