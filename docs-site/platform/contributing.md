# Contributing

MemTrace is open to contributions: code, docs, examples and bug reports. The full guide is [CONTRIBUTING.md](https://github.com/martia-es/memtrace/blob/main/CONTRIBUTING.md) in the repository. This page is the short version.

## Where to start

Open the issues labelled [`good first issue`](https://github.com/martia-es/memtrace/labels/good%20first%20issue). Each one says what to change, which files are involved and when it is done. Comment on the issue before you start.

## The rule: start with the `task` skill

Before modifying any file you must use the `task` skill of Claude Code. It is mandatory, also for small changes. The flow is:

1. `/task <what you want>` defines the change in a task file under `tasks/`: request, answers, files and acceptance criteria.
2. You approve it with `/approve <id>`. Nothing is edited before that.
3. The assistant builds it and records the evidence for each criterion.
4. You confirm its assumptions with `/confirm <id>`.
5. A maintainer accepts it on your pull request.

Commit the task file in your pull request: without it the change is not merged.

## Before you open the pull request

- Work in a git worktree and use Conventional Commits (`feat(api): …`, `fix(sdk): …`, `docs(readme): …`).
- Run the tests of the folder you changed. The commands are in the guide.
- Update this documentation if a user can see the change.

## Reporting problems

- Bugs and ideas: open an issue with the template.
- Security problems: do **not** open a public issue. Use **Report a vulnerability** in the repository's Security tab ([policy](https://github.com/martia-es/memtrace/blob/main/SECURITY.md)).
