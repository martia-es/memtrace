---
id: T-20261216-helm-badge
status: done
phase: Adopción (primera impresión del repo)
depends_on: T-20261216-helm-sync
files:
  - README.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: f00f754f0da5
sessions: 019a98bc-3cdb-4d27-905b-c6356aad09b8
accepted_by: Marta
accepted_on: 2026-12-16
---
# Add the Helm chart badge to the README

## Request
"Ok, ponlo" (the `Helm chart` badge left out of the README while the workflow was failing; it is green again since T-20261216-helm-sync).

## Clarifications
- none: one line added to one file (README.md), no change of behaviour, structure or public contract; the request is explicit ("ponlo") and the badge was already described in T-20261216-readme-order.

## Target shape
One new line in the badge row of `README.md`, after the Load gate badge:

```
[![Helm chart](https://github.com/martia-es/memtrace/actions/workflows/helm-chart.yml/badge.svg)](https://github.com/martia-es/memtrace/actions/workflows/helm-chart.yml)
```

## Decisions
- Same format and host as the other workflow badges (GitHub's own `badge.svg`), so it always shows the latest run on the default branch.

## Acceptance criteria
- [x] The README badge row includes the Helm chart badge, and the badge URL answers 200 | evidence: line added after the Load gate badge; curl on the badge.svg returned 200
- [x] `python3 scripts/check-md-links.py` passes | evidence: "OK: 203 Markdown files, no broken relative links"

## Assumptions
- none

## Next step
Built. Person validates, `/accept` and merge.

## History
