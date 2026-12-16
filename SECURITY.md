# Security policy

## Report a vulnerability

Please **do not open a public issue** for a security problem.

Use GitHub's private reporting instead: go to the [Security tab](https://github.com/martia-es/memtrace/security) of the repository and choose **Report a vulnerability**. Only the maintainers can read your report.

Include what you can:

- What is affected (component, file or endpoint) and the version or commit.
- Steps to reproduce, or a proof of concept.
- The impact you expect (for example, reading another tenant's traces).

Do not include real personal data or real credentials in the report.

## What to expect

- We acknowledge your report as soon as we can and tell you whether we can reproduce it.
- We fix confirmed problems and publish the fix before disclosing details.
- We credit you in the release notes if you want, and keep you anonymous if you prefer.

## Scope

In scope: the SDKs (`sdk/`), the API and ingest service (`api/`), the dashboard (`dashboard/`), the analytics jobs (`analytics/`), the migrations and the deployment files (`k8s/`, `deploy/helm/`).

Out of scope: weaknesses in third-party software that MemTrace only deploys (ClickHouse, Postgres, Kafka, the OpenTelemetry Collector). Report those to the upstream project. Known multi-tenant gaps we already track are listed in [`docs/security-pending.md`](docs/security-pending.md).

## Supported versions

Only the latest release of each SDK and the `main` branch receive security fixes.
