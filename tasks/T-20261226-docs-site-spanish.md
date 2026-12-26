---
id: T-20261226-docs-site-spanish
status: done
phase: docs
review: human
files:
  - docs-site/es/
  - docs-site/.vitepress/config.ts
  - docs-site/.vitepress/theme/
  - CLAUDE.md
approved_by: Marta
approved_on: 2026-12-26
fingerprint: 86ff3c2a3af2
sessions: 3e218849-cabe-4a05-aaa9-1cc5f7a9a5e6
accepted_by: Marta
accepted_on: 2026-12-26
---
# Docs site in Spanish

## Request
"quiero una opcion para traducir al español"

## Clarifications
- Q: Para leer el doc-site en español, ¿cómo lo traducimos? | A: Páginas en español (Recommended) | by: Marta
- Q: Si son páginas en español, ¿qué traducimos ahora? | A: Todo (Recommended) | by: Marta
- Q: Cuando se cambie una página en inglés, ¿qué pasa con la española? | A: Actualizar las dos (Recommended) | by: Marta

## Target shape
```
docs-site/
  index.md  library/  platform/      English, same URLs as today
  es/index.md  es/library/  es/platform/   Spanish, served under /es/
```
- Language selector (English / Español) in the top bar; switching keeps you on the same page.
- In Spanish: page text, menus, sidebar, search box, home page and the interactive components.
- Code, commands, identifiers and on-screen dashboard names that are only in English stay as they are.
- CLAUDE.md gains: "Todo cambio en docs-site/ se hace en inglés y en español (docs-site/es/)."

## Decisions
- VitePress built-in `locales`; no external translation service (answer 1; the site CSP also blocks third parties).
- English stays the default language, so existing links keep working.

## Acceptance criteria
- [x] Every English page has a Spanish one under `es/` | evidence: 40 pages in `{library,platform}` and 40 in `es/`, plus `es/index.md`
- [x] The selector switches language on any page | evidence: built HTML of the Spanish pages links to the same page in English (VitePress switcher); to be seen in the browser by the person
- [x] `npm run build` and `scripts/check-md-links.py` pass, with no broken links or anchors in Spanish pages | evidence: build complete; 341 files OK; anchor/link check over the 41 built Spanish pages: 0 problems
- [x] The GitHub Pages workflow succeeds and `/memtrace/es/` loads | evidence: run 52008805880 ok; `https://martia.es/memtrace/es/` and `/es/library/quickstart.html` return 200

## Assumptions
- [x] Spanish headings keep the English anchors (`{#...}`) | confirmed: Marta 2026-12-26
- [x] Components get their Spanish words from `*.es.*` copies of the data files and inline text | confirmed: Marta 2026-12-26
- [x] "tag" is translated as "etiqueta"; screen and button names stay in English | confirmed: Marta 2026-12-26
- [x] `es/library/feedback.md` links to the Assistants page without `#talk-to-it`: that anchor does not exist (also broken in English, left untouched) | confirmed: Marta 2026-12-26

## Next step
Person validates; then merge to `main` and check the Pages deploy.

## History
