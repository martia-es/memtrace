## What and why

<!-- One or two sentences: what changes and why. Link the issue: Closes #123 -->

## Task file

- [ ] I used the `task` skill before modifying any file (mandatory, see [CONTRIBUTING.md](../CONTRIBUTING.md))
- [ ] The task file `tasks/T-….md` is in this pull request and its assumptions are confirmed

Task id: <!-- T-YYYYMMDD-short-name -->

## Test plan

<!-- How a reviewer can check this by hand: commands to run and what to look at. -->

## Checks

- [ ] I ran the tests and checks of the folders I changed (see CONTRIBUTING.md)
- [ ] I updated `docs-site/` if a user can see the change
- [ ] I followed the architecture rules (SDK only OTLP, dashboard only API, stores behind interfaces)
- [ ] Dashboard changes use the martia components in `dashboard/src/ui/components/`
- [ ] No secrets or personal data in the diff
- [ ] Commits follow Conventional Commits
