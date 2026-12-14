---
id: T-20261214-dropdown-position
status: done
phase: Dashboard UX
files:
  - dashboard/src/styles/app.css
approved_by: Marta
approved_on: 2026-12-14
fingerprint: dab7e5ddb640
sessions: 9a55480e-a7b7-4d6a-9683-5d3ac683bfe6
accepted_by: Marta
accepted_on: 2026-12-14
---
# Dropdown menus open away from their button

## Request
«mira que mal se ve» (screenshot: the «All versions» menu in Conversations opens far from the selector).

## Clarifications
- Q: The fix is one CSS line for every dropdown; side panels and their dark backdrops (model pricing, approval rules, chat) will then cover the whole screen, sidebar and header included. OK? | A: Sí, arreglo general | by: Marta

## Target shape
Every dropdown opens right under its button. `dashboard/src/styles/app.css`:

```css
/* q-layout `container` adds a transform that moves position: fixed elements */
.q-layout-container > .absolute-full { transform: none !important; }
```

## Decisions
- Override the transform instead of removing `container` from q-layout: the layout has no header or drawer that needs it (MainLayout.vue).

## Acceptance criteria
- [x] The versions menu opens under its selector in the browser | evidence: `make dashboard`, Chrome: button bottom-left 615,194; menu 615,198 (before: 835,250)
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in dashboard/ | evidence: typecheck and build exit 0; 1062 tests passed (112 files)

## Assumptions
- none

## Next step
Waiting for acceptance; then merge fix/dropdown-position into main.

## History
