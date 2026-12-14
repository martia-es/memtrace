---
id: T-20261214-dashboard-image-build
status: done
phase: Dashboard UX
files:
  - dashboard/Dockerfile
approved_by: Marta
approved_on: 2026-12-14
fingerprint: 00e4a87621a2
sessions: 644348e0-9174-4ada-b3a4-5ca2bfbb49c1
accepted_by: Marta
accepted_on: 2026-12-14
---
# Dashboard image build fails

## Request
`make up` fails: `contract.ts: error TS2307: Cannot find module '../../../domain/metric-report'`.

## Clarifications
- none: build fix in one file, no behaviour or contract change, the error dictates the fix

## Target shape
`dashboard/Dockerfile` also copies the file that `contract.ts` imports (it has no imports of its own):

    COPY api/src/domain/metric-report.ts /app/api/src/domain/metric-report.ts

## Decisions
- Copy only that file, not the whole `api/src/domain/`.

## Acceptance criteria
- [x] The dashboard image builds | evidence: `docker build -f dashboard/Dockerfile .` finishes without errors (image c021809d04b1)

## Assumptions
- none

## Next step
Approval, then add the line and build the image.

## History
