---
id: T-20261218-api-lock-ioredis
status: done
phase: Scalability (phase 1)
depends_on: T-20261218-read-scaling
files:
  - api/package-lock.json
  - tasks/T-20261218-api-lock-ioredis.md
approved_by: Marta
approved_on: 2026-12-18
fingerprint: 49c7a1ef34fe
sessions: 50d3a7f9-6147-4bf4-9550-1431b4c45e3d
accepted_by: Marta
accepted_on: 2026-12-18
---
# Fix api/package-lock.json so `make up` builds again

## Request
Marta ran `make up` and the API image failed at `npm ci`: the lock file is out of sync (`Missing: lightningcss-darwin-arm64…`, `@rolldown/binding-*`, `fsevents` from lock file).

## Clarifications
- none: one lock file, no change of behaviour or public contract, no alternative to choose (the lock must list the same packages as before plus `ioredis`), not sensitive.

## Target shape
`api/package-lock.json` = the lock of `main` before the read-scaling merge (commit 5a9fd61) plus `ioredis@^6.2.0` and its own dependencies, keeping every optional platform package. `api/package.json` is unchanged. `cd api && npm ci` works.

## Decisions
- Regenerate from the earlier lock with `npm install --package-lock-only --ignore-scripts ioredis@^6.2.0`, because a normal `npm install` on macOS prunes the optional packages of other platforms from the lock (npm bug 4828), which is what broke it. Recorded assumption, not asked.

## Acceptance criteria
- [x] `npm ci` passes in a clean copy of `api/` | evidence: copied `package.json` + the new lock to an empty folder, `npm ci --ignore-scripts --dry-run` -> no "out of sync" error. The real Docker build is run by Marta with `make up`.
- [x] The only differences from the earlier lock are `ioredis` and its dependencies | evidence: against the broken lock in `main`, `git diff` = 540 insertions and 0 removals (the 27 platform packages come back); against 5a9fd61 the lock gains only `@ioredis/commands`, `debug`, `denque`, `ioredis`, `ms`, `redis-errors`, `standard-as-callback`.

## Assumptions
- [x] The Docker image runs on Linux, so the Linux optional packages must stay in the lock. | confirmed: Marta 2026-12-18
- [x] `npm install --package-lock-only` also prunes those packages (same npm bug), so the lock was built by copying the 7 `ioredis` entries and the root dependency into the earlier lock with a script, not by npm. | confirmed: Marta 2026-12-18

## Next step
Marta runs `make up` (it must get past `npm ci`), then `/confirm` and `/accept`; merge to main after that.

## History
- 2026-12-18 · definition created in `fix/api-lock-ioredis`.
