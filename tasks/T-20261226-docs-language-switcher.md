---
id: T-20261226-docs-language-switcher
status: done
phase: docs
files:
  - docs-site/.vitepress/theme/style.css
approved_by: Marta
approved_on: 2026-12-26
fingerprint: a237f9b253d8
sessions: 3e218849-cabe-4a05-aaa9-1cc5f7a9a5e6
accepted_by: Marta
accepted_on: 2026-12-26
---
# Docs: make the language switcher visible

## Request
"quiero que dentro de la pagina de doc se pueda cambiar manualmente el idioma"

## Clarifications
- none: bug fix in one stylesheet. The switcher exists but is drawn dark on the dark top bar, so it cannot be seen.

## Target shape
Top bar: `Library  Platform | 文A EN ⌄ | theme toggle`, in the same light colour as the menu links (`ES` when reading in Spanish). Clicking it lists the other language.

Delivery: commit, merge to `main` (simple UI change), GitHub Pages deploys it.

## Decisions
- Only CSS: keep the VitePress switcher, colour it and add the current language code.

## Acceptance criteria
- [x] The switcher is visible in the top bar on the live site | evidence: run 52009531027 ok; browser screenshot of martia.es/memtrace/platform/ shows "文A EN"
- [x] Choosing the other language opens the same page in that language | evidence: in the local preview, choosing Español on /platform/ opened /es/platform/

## Assumptions
- none

## Next step
Approval, then edit and check in the browser.

## History
