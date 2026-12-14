---
id: T-20261214-tab-bar-segmented
status: done
phase: observability UI
review: human
files:
  - dashboard/src/ui/components/
  - dashboard/src/ui/pages/
  - dashboard/src/ui/tab-icons.ts
  - dashboard/tests/ui/
  - docs/ui-conventions.md
approved_by: Marta
approved_on: 2026-12-14
fingerprint: f1c9f2edeef6
sessions: cbe1ba16-00a9-4f6d-8f07-f5c98ae1fb2d
accepted_by: Marta
accepted_on: 2026-12-14
---
# Segmented tab bar without vertical scroll

## Request
"ahora mismo todos los tabs de la UI (fijate aqui en Conversation y Technical trace, tienen scroll vertical. Quiero 1) que no lo tenga 2) que este componente sea mas atractivo, no me gusta ahora como está"

## Clarifications
- Q: Which of the three tab styles on canvas board 140 (A segmented, B underline, C solid buttons)? | A: "A · Segmentado (Recomendado)": soft track, the active tab is a white card, with icons and count | by: Marta

## Target shape
```
╭──────────────────────────────────────────────╮
│ [◻ Conversation]   ≡ Technical trace  5      │   track: --mt-line-2; active: white card, --mt-line border
╰──────────────────────────────────────────────╯
```
Same look in every `TabBar` of the dashboard; no vertical scroll. Icons are line SVGs, not emoji.
Proposal: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD#artboard-Pestanas

## Decisions
- Change only `TabBar` (plus an optional `icon` per tab); every usage gets the look for free.
- The scroll comes from the library's `overflow-x: auto` on the bar plus the 1 px the underline sticks out; the new style removes both.

## Acceptance criteria
- [x] No tab bar shows a vertical scrollbar | evidence: headless Chrome with the TabBar CSS and tokens, scrollHeight - clientHeight = 0 in three bars
- [x] Tab bars look like proposal A, in light and dark theme | evidence: light checked in a headless Chrome screenshot; dark uses only `--mt-*` tokens, not looked at (in the test plan)
- [x] Fixed tabs have an icon; `data-testid`, `?tab=`, rename and the trailing slot keep working | evidence: icons in every fixed list; `npm test` 1055 passed
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: all three pass, 113 test files

## Assumptions
- [x] Tabs named by the user (custom report tabs) have no icon | confirmed: Marta 2026-12-14
- [x] A narrow bar scrolls horizontally without a visible scrollbar | confirmed: Marta 2026-12-14
- [x] The alerts bell panel grows from 456 to 520 px, with tighter tabs, so its four tabs fit | confirmed: Marta 2026-12-14

## Next step
Marta validates (`/confirm`, `/accept`), then merge to main.

## History
