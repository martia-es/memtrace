---
id: T-20261224-approvals-path
status: done
phase: Dashboard UX
files:
  - dashboard/src/ui/components/ApprovalFlowChart.vue
  - dashboard/src/ui/i18n/
  - dashboard/tests/ui/prompt-approvals.test.ts
  - docs-site/platform/prompts.md
approved_by: Marta
approved_on: 2026-12-24
fingerprint: e8fa1436cf08
sessions: 5cb07b61-8083-47de-ab1f-e4b7ce0d55f2
accepted_by: Marta
accepted_on: 2026-12-24
---
# Approvals shown as a visual path

## Request
"esto hay que cambiarlo, no se entiende bien" (Settings › Approvals). A first list proposal was
rejected ("no me gusta, es poco visual"); the path proposal was accepted ("eso me gusta mas!").

## Clarifications
- Q: ¿Qué diseño? | A: "eso me gusta mas!" (el recorrido con círculos y avatares) | by: Marta
- Q: ¿Cambio al diseño nuevo en Settings y en la pantalla de cada prompt? | A: "En los dos" | by: Marta

## Target shape
Proposal: https://claude.ai/artifact/6gwybELrAPkFbnt9C1XfUD (artboard "AprobacionesLista").

```
   (PUBLISH)───────(dev)───────────(pre)───────────(pro)
    Publish        Move dev        Move pre        Move pro
  [T]    (MF)        [B]          [B]   (MF)      [B]   (MF)
  Technical Marta   Business    Business Marta   Business Marta
         (always)                      (always)        (always)
   [Edit]          [Edit]          [Edit]          [Edit]
```
- A line joins one circle per step (environment colours as today).
- Under each step, one avatar per requirement: square with the profile letter, or the person's photo;
  short caption (`Any Technical`, `2 × Business`, name + `always`). No big counters, no long sentences.
- The four steps fit in the Settings modal without horizontal cut; narrow screens stack vertically.
- Kept: pending request and Approved/Missing marks, organization floor, agent mode, Edit drawer.

## Decisions
- Only `ApprovalFlowChart.vue` changes, so both screens get the design (clarification 2).
- No API, data model or editor drawer changes.

## Acceptance criteria
- [ ] Settings › Approvals shows the path with the four steps visible and not cut at the screenshot's width
- [ ] The prompt screen shows the same path, with approved/missing per avatar on a pending request
- [ ] At 375 px there is no horizontal page scroll
- [x] `npm run typecheck`, `npm test` and `npm run build` pass in `dashboard/` | evidence: typecheck clean, 142 files / 1235 tests passed, build ok

## Assumptions
- [x] `docs-site/platform/prompts.md` describes the old cards, so its paragraph is rewritten | confirmed: Marta 2026-12-24
- [x] The per-step subtitle and the big approval counter are removed (not in the accepted drawing) | confirmed: Marta 2026-12-24

## Next step
Marta checks the three visual criteria at http://localhost:5199 (vite from this worktree, API of the cluster); the Chrome extension was not connected, so they are not verified yet.

## History
