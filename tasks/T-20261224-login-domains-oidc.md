---
id: T-20261224-login-domains-oidc
status: done
phase: Identity (phase 1.5)
review: human
files:
  - api/src/auth.ts
  - api/src/domain/sign-in-policy.ts
  - api/src/application/sign-in-policy-service.ts
  - api/src/application/ports/
  - api/src/adapters/outbound/postgres/postgres-identity-repository.ts
  - api/src/dependency-container.ts
  - api/src/app/api/v1/auth-providers/
  - api/tests/
  - dashboard/src/ui/pages/LoginPage.vue
  - dashboard/src/adapters/outbound/browser-auth.ts
  - dashboard/src/ui/i18n/
  - .env.example
  - k8s/50-api.yaml
  - k8s/secrets/
  - deploy/compose/docker-compose.yml
  - deploy/helm/memtrace/
  - docs-site/platform/
  - docs/adrs/identity/adr-052-permission-based-roles-and-external-identity-mapping.md
  - docs/adrs/README.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: eb1cc33255ee
sessions: a6a9cb66-6688-4852-a891-6f0f2d5ecf0c
accepted_by: Marta
accepted_on: 2026-12-24
---
# Allowed sign-in domains and a generic OIDC provider

## Request
"¿Una empresa con LDAP / EntraID / Google podría integrarse?" → "Como lo arreglamos?" → "okay".

## Clarifications
- Q: With no domain configured, what happens? | A: "Abierto (Recomendado)" | by: Marta
- Q: With the filter on, who outside those domains can sign in? | A: "Invitados (Recomendado)": pending invitation, partner grant or SCIM | by: Marta
- Q: How should the generic OIDC login be? | A: "Uno configurable (Recomendado)": issuer, client, secret and button name | by: Marta

## Target shape
```
AUTH_ALLOWED_DOMAINS=empresa.com,filial.es     # empty: anyone, as today
OIDC_ISSUER=https://sso.empresa.com/realms/main
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_NAME=Empresa SSO                          # button: "Sign in with Empresa SSO"
```
- Login page: the third button appears only when the OIDC variables are set.
- A rejected person sees "Your account is not allowed to sign in here".

## Decisions
- Filter and OIDC as answered above.
- One provider per installation; per-organization providers stay out (ADR-052, no secret manager).
- SAML and LDAP are reached through a broker such as Keycloak; no native support.

## Acceptance criteria
- [x] With the filter on, another domain is rejected and no account is created | evidence: Keycloak + Postgres run, eve@otra.com -> /login?error=AccessDenied, no row in users
- [x] An invited, partner-granted or SCIM user from another domain signs in | evidence: inv@otra.com signs in twice (pending invitation, then membership). Partner and SCIM branches of the query ran but had no rows: not exercised
- [x] With the filter empty, sign-in behaves as today | evidence: same run without AUTH_ALLOWED_DOMAINS, eve gets a session; unit test
- [x] Sign-in works against a local Keycloak and its groups give roles | evidence: ana -> session, experiment_memberships technical/oidc
- [x] Docs no longer suggest that Okta works as login without this provider; ADR-052 extended | evidence: access-control.md and ADR-052 amendment; check-md-links OK

## Assumptions
- [x] An email the provider marks as not verified is rejected when the filter is on | confirmed: Marta 2026-12-24
- [x] Existing accounts outside the allowed domains (and not invited, partner or SCIM) cannot sign in again | confirmed: Marta 2026-12-24
- [x] The generic provider rejects unverified emails even without a filter | confirmed: Marta 2026-12-24
- [x] "Invited" means: invitation, membership, partner grant or SCIM user in an organization that has an org_admin of an allowed domain | confirmed: Marta 2026-12-24
- [x] Sessions already open are not closed when the filter is turned on | confirmed: Marta 2026-12-24
- [x] Domains match exactly (no subdomains) | confirmed: Marta 2026-12-24

## Next step
Person validates (test plan in the hand-over), /confirm, /accept; then merge. Not checked: login page in a browser, real Okta/Entra, partner and SCIM exceptions. Full suites: api 2 failures and dashboard 1 under load, all pass when run alone after the rate-limit fix.

## History
