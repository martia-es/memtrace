---
id: T-20261216-contributing
status: done
phase: Maintenance (community and adoption)
review: human
files:
  - CONTRIBUTING.md
  - CODE_OF_CONDUCT.md
  - SECURITY.md
  - .github/ISSUE_TEMPLATE/
  - .github/pull_request_template.md
  - README.md
  - docs-site/platform/contributing.md
  - docs-site/.vitepress/config.ts
  - tasks/T-20261216-contributing.md
approved_by: Marta
approved_on: 2026-12-16
fingerprint: 91ebfcd55a0b
sessions: 1a33d7c7-f6e0-496e-9a54-eac4ad03631f
accepted_by: Marta
accepted_on: 2026-12-16
---
# CONTRIBUTING.md, community files and a first batch of good first issues

## Request
"CONTRIBUTING.md y good first issues: ahora mismo no hay ninguno de los dos, y sin eso la comunidad no tiene puerta de entrada. ¿Cómo hacemos esto?" and "Debes explicar que es obligatorio usar la skill task también!"

## Clarifications
- Q: Language of CONTRIBUTING.md and the issue/PR templates | A: English | by: Marta
- Q: For an outside contributor, who is "the person" in the `task` skill (`/approve`, `/confirm`, `/accept`)? | A: The contributor approves their own task; Marta does the final acceptance on the PR | by: Marta
- Q: What else is in this task besides CONTRIBUTING.md? | A: Issue and PR templates, CODE_OF_CONDUCT.md, SECURITY.md, a link from the README and from docs-site | by: Marta
- Q: Where do the good first issues come from? | A: A mix: the small items of `docs/backlog.md` plus small gaps found in docs-site, examples, SDK tests and types | by: Marta
- Q: Contact channel for SECURITY.md and CODE_OF_CONDUCT.md | A: GitHub private vulnerability reporting (no public email) | by: Marta
- Q: Where is the issue list reviewed before publishing? | A: In this task file (section "Good first issues (draft)"), not in a public doc; published with `gh issue create` only after Marta's ok | by: Marta
- Q: Review level and CLAUDE.md | A: `review: human`; CLAUDE.md is not touched (it already imposes the `task` skill) | by: Marta
- Q: Dependencies/conflicts | A: not applicable: no other task touches these files; work is in worktree `.worktrees/contributing`, branch `docs/contributing` | by: Claude (observed in `git worktree list`)

## Target shape
```
CONTRIBUTING.md                      # new, English
CODE_OF_CONDUCT.md                   # new, Contributor Covenant 2.1, reports via GitHub private advisory
SECURITY.md                          # new, "Report a vulnerability" button, no public email
.github/
  pull_request_template.md           # checklist: task file included, tests run, docs updated
  ISSUE_TEMPLATE/
    bug_report.yml
    feature_request.yml
    good_first_issue.yml             # for maintainers: context, files, "done when"
    config.yml                       # no blank issues; link to docs-site
docs-site/platform/contributing.md   # short user-facing page, linked from the sidebar
README.md                            # one line linking to CONTRIBUTING.md
```

`CONTRIBUTING.md` sections: welcome and where to start (good first issue label) · run it locally
(`make up`, `make help`) · repo map and the architecture rules (SDK only OTLP, dashboard only API,
API stores behind interfaces) · tests per folder (the commands of CLAUDE.md) · **Changes always
start with the `task` skill (mandatory)**: what it is, the flow `definition → in_progress →
verification → done`, the contributor types `/approve`, `/confirm` and the maintainer does the
final `/accept` on the PR, the task file `tasks/T-…md` goes in the PR · worktree + branch naming and
Conventional Commits · UI changes use the martia components and need a proposal first ·
ADRs only for hard-to-revert decisions · how to open a PR · link to CODE_OF_CONDUCT and SECURITY.

The good first issue list (5 to 8 items, each with title, context, files, "done when", suggested
area label) is written into this file under `## Good first issues (draft)` during the build.
Nothing is published to GitHub until Marta says so.

## Decisions
- English for all new community files (clarification 1).
- The `task` skill is stated as mandatory in CONTRIBUTING.md and in the PR template checklist (the request).
- Acceptance model for outside contributors: contributor approves, maintainer accepts (clarification 2).
- Private vulnerability reporting instead of an email so no personal data is published (clarification 5). It must be enabled in the repo settings by Marta; the file says so in the hand-over.
- The draft list lives in this task file because it is not public and does not add a new folder (clarification 6).
- The README already has the section "Changes to the repo: always with the `task` skill"; CONTRIBUTING.md links to it instead of duplicating it.

## Acceptance criteria
- [x] CONTRIBUTING.md exists, in English, and states that using the `task` skill before modifying any file is mandatory | evidence: section "Every change starts with the `task` skill (mandatory)" in CONTRIBUTING.md
- [x] CODE_OF_CONDUCT.md and SECURITY.md exist and contain no personal email | evidence: both files written; contact is the GitHub private report; `grep -c INSERT CODE_OF_CONDUCT.md` = 0
- [x] Issue templates and the PR template exist and are valid (YAML parses; PR template has the `task` checkbox) | evidence: `yaml.safe_load` ok for the 4 files in `.github/ISSUE_TEMPLATE/`; checkbox in `.github/pull_request_template.md`
- [x] README and the docs-site sidebar link to the contributing guide | evidence: new "Contributing" line in README "Additional Documentation" and "Contributing" entry in `docs-site/.vitepress/config.ts`
- [x] `python3 scripts/check-md-links.py` passes and `docs-site` builds | evidence: "OK: 204 Markdown files, no broken relative links"; `npm run build` in `docs-site/` ends with "build complete". It prints a `TypeError ... 'event'` that also happens on `main` (not from this change; it is draft issue 3)
- [x] The draft of 5 to 8 good first issues is in this file; none is published | evidence: 7 issues in "Good first issues (draft)"; no `gh issue create` was run
- [x] Each draft issue points to files that exist in the repo | evidence: checked with `ls` on 2026-12-16 (`examples/`, `docs-site/library/`, `sdk/python/CHANGELOG.md`, `api/src/domain/framework.ts`, `api/src/domain/markdown.ts`, `api/tests/domain/agreement.test.ts`, ADR-053, `docs-site/platform/access-control.md`); the files the issues ask to create do not exist yet, on purpose

## Assumptions
- [x] The label for new contributors is `good first issue` plus an area label (`docs`, `sdk`, `api`, `dashboard`) | confirmed: Marta 2026-12-16
- [x] The Code of Conduct is the unmodified Contributor Covenant 2.1 text | confirmed: Marta 2026-12-16
- [x] The docs-site page is a short summary that links to CONTRIBUTING.md on GitHub | confirmed: Marta 2026-12-16
- [x] The Code of Conduct text only changes the contact line (the Covenant's placeholder), pointing to the private GitHub report | confirmed: Marta 2026-12-16
- [x] The repo is `martia-es/memtrace` (from `git remote -v`), so the links in the new files use that address | confirmed: Marta 2026-12-16
- [x] The issue template config disables blank issues and links only the private security report (I removed a docs link I could not verify) | confirmed: Marta 2026-12-16
- [x] The PR template has a Task file section with a checkbox for the `task` skill, a test plan and a checklist | confirmed: Marta 2026-12-16
- [x] The README line was added under "Additional Documentation" and nothing else in the README changed | confirmed: Marta 2026-12-16
- [x] Draft issue 3 (the build TypeError) is a real symptom seen on `main` and on this branch, but its cause is unknown | confirmed: Marta 2026-12-16
- [x] I did not add a "Contributing" entry anywhere else in docs-site (only the platform sidebar) | confirmed: Marta 2026-12-16

## Next step
Marta validates with the test plan, runs `/confirm T-20261216-contributing` and `/accept T-20261216-contributing`, and decides which draft issues to publish.

## Good first issues (draft)
Not published. Each one will be created with the `good_first_issue.yml` template, the label `good first issue` and an area label. Paths were checked against the repo on 2026-12-16.

1. **docs: add a README to `examples/`** (area: docs). Context: `examples/` has 12 scripts (`01_raw_agent.py` to `08_agent_security.py`) and no README; `docs-site/library/quickstart.md` line 86 only says "more runnable agents are in `examples/`". Where: new `examples/README.md`; each script already has a docstring with "Run" and "Needs" lines to copy from. Done when: the README lists every example with one sentence, the command to run it and its extras (`pip install -e "sdk/python[eval,security]"` style), and `python3 scripts/check-md-links.py` passes.
2. **docs: add a Troubleshooting page to the library docs** (docs). Context: `docs-site/library/` has no page for "my traces do not show up". Where: new `docs-site/library/troubleshooting.md` and one entry in the sidebar of `docs-site/.vitepress/config.ts`; model on `docs-site/library/authentication.md`. Done when: it covers at least a 401 (invalid or revoked key), a 403 (`service.name` does not match the experiment's key, ADR-085) and "spans arrive late" (batching), each with the symptom, cause and fix, and `npm run build` in `docs-site/` succeeds.
3. **docs-site: find and fix the TypeError in `npm run build`** (docs). Context: `vitepress build` finishes but prints `TypeError: Cannot read properties of undefined (reading 'event')` while rendering pages (also on `main`). Where: `docs-site/`. Done when: `npm ci && npm run build` in `docs-site/` prints no error, and the issue or PR says which page or component caused it.
4. **sdk-typescript: add a CHANGELOG.md** (sdk). Context: `sdk/python/CHANGELOG.md` exists and `sdk/typescript/` has none, although the package is published on npm as `@memtrace-ai/sdk`. Where: new `sdk/typescript/CHANGELOG.md`, same format as the Python one; the history comes from `git log -- sdk/typescript`. Done when: the file lists the released versions of `package.json` with their main changes and links to it from `sdk/typescript/README.md`.
5. **api: unit tests for `detectFramework`** (api). Context: `api/src/domain/framework.ts` (22 lines) maps `memtrace.framework` and native scope names to labels (LangChain, LangGraph, Pydantic AI) and has no direct test. Where: new `api/tests/domain/framework.test.ts`; copy the style of `api/tests/domain/agreement.test.ts`. Done when: tests cover an explicit marker, a native scope, an unknown scope and an unknown marker returning `null`, and `npm test` passes in `api/`.
6. **api: unit tests for the report Markdown parser** (api). Context: `api/src/domain/markdown.ts` turns the text blocks of a report into a tree and must never produce unsafe links (only `http(s)` and `mailto:` are allowed); it has no test. Where: new `api/tests/domain/markdown.test.ts`. Done when: tests cover bold, italic, a safe link, an unsafe link (`javascript:`) kept as plain text, headings and ordered and unordered lists, and `npm test` passes in `api/`.
7. **backlog: answer question Q3 with usage evidence** (docs). Context: `docs/backlog.md` item M6 and question Q3 ask whether the per-environment access control (ADR-053) is used. Where: read `docs/adrs/governance/adr-053-assistant-registry-data-model.md` and `docs-site/platform/access-control.md`. Done when: a short comment on the issue says what the control does today and whether the docs explain it clearly; no code change. (Tagged `discussion`; the decision stays with the maintainers.)

To check before publishing: that the labels `good first issue`, `docs`, `sdk`, `api` exist in the repo (`gh label list`).

## History
- 2026-12-16 Defined with Marta (two rounds of questions).
