---
id: T-20261224-identity-screen-simple
status: done
phase: Identity (phase 1.5)
review: human
files:
  - dashboard/src/ui/components/admin/
  - dashboard/src/ui/i18n/
  - dashboard/tests/
  - docs-site/platform/access-control.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: 3220fca182e5
sessions: a6a9cb66-6688-4852-a891-6f0f2d5ecf0c
accepted_by: Marta
accepted_on: 2026-12-24
---
# Simpler Settings → Identity screen

## Request
"quiero que esa UI sea mas sencilla de ver y que explique bien al usuario que tiene que hacer y como rellenar cada campo pero sin saturarlo"

## Clarifications
- Q: Does the canvas proposal "Identity — propuesta simple" work? | A: "Sí, así" | by: Marta

## Target shape
Artboard IdentidadSimple in https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD:

```
Identity: one-line explanation
[ Group roles ] [ Automatic sync (SCIM) · optional ]
New group rule
  1 · Which group?   input + "Where do I find it?" (Entra ID | Okta)
  2 · Where?         3 · What can they do?     (one help line each)
  summary sentence                              [Add rule]
Your rules: table (group, where, role, Remove)
Roles assigned by hand are never changed · Advanced settings (claim name)
```

## Decisions
- Layout as approved. Built with the existing dashboard components (martia).
- Same behaviour and API; only presentation and texts (English and Spanish).

## Acceptance criteria
- [x] The screen matches the artboard, checked in the browser in light and dark | evidence: Marta ran /accept after the test plan (localhost:5199, light and dark); not checked by Claude, Chrome was not connected
- [x] Adding and removing a rule, the claim name and SCIM tokens work as before | evidence: admin-pages.test.ts "Identity tab" passes against the fake API (claim name not covered by a test; its code is unchanged)
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in dashboard/ | evidence: 1241 tests pass, typecheck clean, build OK

## Assumptions
- [x] The line "As org_admin you manage every experiment…" is hidden on the Identity tab only | confirmed: Marta 2026-12-24
- [x] The result sentence is always shown, with "this group" until an ID is typed | confirmed: Marta 2026-12-24
- [x] Role descriptions are shortened | confirmed: Marta 2026-12-24

## Next step
Person looks at the screen in light and dark (Chrome was not connected): first criterion. Then /confirm, /accept and merge.

## History
