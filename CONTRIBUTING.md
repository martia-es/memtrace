# Contributing to MemTrace

Thanks for wanting to help. MemTrace is observability (Trace) and learning (Mem) for AI agents, running locally on Kubernetes (kind). This guide gets you from "I want to help" to a merged pull request.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). To report a vulnerability, read [SECURITY.md](SECURITY.md) first: do not open a public issue.

## Where to start

- Look for issues labelled [`good first issue`](https://github.com/martia-es/memtrace/labels/good%20first%20issue). Each one says what to change, which files are involved and when it is done.
- Comment on the issue before you start so two people do not do the same work.
- Not sure about an idea? Open a feature request first and we agree on scope before you write code.

## Run it locally

You need Docker (or another container engine), `kind`, `kubectl` and `make`. The README has the full [quickstart](README.md#-quickstart); in short:

```bash
make up        # bring the whole stack up in kind
make help      # list every command
make down      # stop it
```

`make reset` and `make db-reset` **delete data**. Do not run them on a cluster you care about.

## How the repo is organised

| Folder | What it is |
|---|---|
| `sdk/python/`, `sdk/typescript/` | SDKs (OTLP). Shared scenarios live in `sdk/conformance/` |
| `api/` | Next.js + TypeScript: query API, ingest service (`src/ingest/`) and workers (`src/worker/`) |
| `dashboard/` | Vue 3 + Quasar |
| `analytics/` | Python jobs (topics, pricing, quality, Mem) |
| `migrations/` | Versioned SQL for ClickHouse and Postgres |
| `k8s/`, `deploy/helm/` | Kustomize (development) and Helm (production). They must stay in sync |
| `docs/`, `docs-site/` | Internal docs and public docs |
| `weather_assistant/`, `rag_assistant/`, `examples/` | Example agents |

Architecture rules that every change must respect (the full vision is in [`docs/roadmap.md`](docs/roadmap.md)):

- The SDK only speaks OTLP with the `gen_ai.*` conventions. It never knows the data store.
- The dashboard only talks to the API.
- In the API, data stores sit behind interfaces (`src/domain/`, `src/application/`, `src/adapters/`). No raw SQL in endpoints.

## Every change starts with the `task` skill (mandatory)

Before modifying **any** file you must use the `task` skill of [Claude Code](https://claude.com/claude-code). It is not optional, and it applies to small changes too (typos in docs included). The repo ships the skill and the hooks in `.claude/`, so they work as soon as you open the project with Claude Code. Hooks block edits when there is no approved task covering that file.

How it works (details in [the skill](.claude/skills/task/SKILL.md) and the [README](README.md#-changes-to-the-repo-always-with-the-task-skill)):

1. **Define.** Run `/task <what you want to change>`. The assistant reads the code, asks you what is unclear and writes `tasks/T-YYYYMMDD-short-name.md`: request, answers, target shape, acceptance criteria and the exact files it will touch.
2. **Approve.** You review the definition and type `/approve <id>`. Nothing is edited before that.
3. **Build.** The assistant changes only the files listed in the task. If it needs another file, the task goes back to `definition` and you approve again.
4. **Verify.** Each acceptance criterion gets real evidence (a command and its result). The assistant lists every assumption it made; you confirm them with `/confirm <id>`.
5. **Accept.** A maintainer does the final acceptance on your pull request (`/accept <id>`, or `/reject <id> <reason>` to send it back).

States: `definition` → `in_progress` → `verification` → `done`.

**Commit the task file (`tasks/T-…md`) in your pull request.** It is the record of what was asked, what was decided and how it was checked, and the reviewer reads it first. A pull request without its task file will not be merged.

## Branches and commits

- Work in a [git worktree](https://git-scm.com/docs/git-worktree) so your work does not collide with anyone else's:

  ```bash
  git worktree add .worktrees/my-change -b docs/my-change main
  ```

- Branch names: `feat/…`, `fix/…`, `docs/…`, `chore/…`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `feat(api): add the cost budget endpoint`, `fix(sdk): flush spans on exit`, `docs(readme): fix the quickstart link`. One logical change per commit.
- Never commit secrets: `.env` files, `k8s/secrets/*.env` or credentials.

## Tests and checks

Run the ones for the folder you changed before opening the pull request.

| Folder | Commands |
|---|---|
| `api/` | `npm run typecheck`, `npm test`, `npm run test:integration` (needs ClickHouse) |
| `dashboard/` | `npm run typecheck`, `npm test`, `npm run build` |
| `sdk/python/` | `pip install -e ".[dev]"`, `ruff check memtrace tests`, `mypy memtrace`, `pytest -q` |
| `sdk/typescript/` | `npm run typecheck`, `npm test`, `npm run build` |
| Markdown links | `python3 scripts/check-md-links.py` |
| Helm and Kustomize | `python3 scripts/check-helm-parity.py` |

Integration tests that need ClickHouse must use an isolated ClickHouse instance. Never run migrations by hand on the database of your running cluster.

## Documentation

- Public documentation (how to *use* the library or the platform) goes in `docs-site/`. Update it when you add or change something a user can see.
- Internal documentation goes where [`docs/README.md`](docs/README.md) says. Pending work goes in [`docs/backlog.md`](docs/backlog.md).
- Write an ADR only for a hard-to-revert architecture decision (a new store, a protocol, a data model, a security boundary, a public contract) that touches more than one component and has real alternatives. Read [`docs/adrs/README.md`](docs/adrs/README.md) first for the criteria, index and numbering. A new screen or an endpoint that follows an existing pattern is not an ADR.
- Keep the README short: it is a basic guide to the structure and the commands to bring the project up.

## Dashboard changes

- Use the martia component library (`@martia_es/*`) through the components in `dashboard/src/ui/components/`. Do not create your own elements or styles when a component exists. See [`docs/ui-conventions.md`](docs/ui-conventions.md).
- Flat colours only: no gradients.
- For a large UI change, open an issue with a proposal (a mock or a screenshot) and wait for a maintainer's ok before building it.

## Opening the pull request

1. Push your branch and open a pull request against `main`.
2. Fill in the template: it asks for the task file, the tests you ran and the docs you updated.
3. Include a short test plan so a reviewer can check the change by hand.
4. A maintainer reviews, may ask for changes and, when everything is accepted, merges.

Questions? Open a [discussion or an issue](https://github.com/martia-es/memtrace/issues). Thank you for contributing.
